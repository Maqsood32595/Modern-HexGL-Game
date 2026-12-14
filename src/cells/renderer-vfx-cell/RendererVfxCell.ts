import * as THREE from 'three';
import { QUALITY_PROFILES } from '../../config/gameConfig';
import { getTrackConfig } from '../../config/trackLayoutConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { QualityTier, TrackId, TrackSample } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import { damp } from '../../shared/math/mathUtils';
import { ChaseCamera } from './camera/ChaseCamera';
import manifest from './cell.manifest.json';
import { CraftFleetChildCell } from './children/craft-fleet-cell';
import { HorizonEnvironmentChildCell } from './children/horizon-environment-cell';
import { PostFxWatchdogChildCell } from './children/postfx-watchdog-cell';
import { TrackPropsChildCell } from './children/track-props-cell';

export class RendererVfxCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private chaseCam!: ChaseCamera;

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private horizonChild!: HorizonEnvironmentChildCell;
  private trackPropsChild!: TrackPropsChildCell;
  private craftFleetChild!: CraftFleetChildCell;
  private postFxChild!: PostFxWatchdogChildCell;

  private worldGroup: THREE.Group | null = null;
  private worldDispose: (() => void) | null = null;
  private worldSetTime: ((t: number) => void) | null = null;
  private builtTrackId: TrackId | null = null;

  private dawnSkyTex: THREE.Texture | null = null;
  private envTex: THREE.Texture | null = null;

  private qualityTier: QualityTier = 'high';
  private webglAvailable = true;
  private adaptiveBypassPost = false;
  private renderPausedOnce = false;
  private disposed = false;
  private boostVisual = 0;
  private elapsedVisual = 0;
  private unsubs: (() => void)[] = [];
  private cleanupWindowListeners: (() => void)[] = [];
  private readonly tmpBasis = new THREE.Matrix4();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();

  create(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b162a);
    this.scene.fog = new THREE.FogExp2(0x132440, 0.00145);

    this.horizonChild = new HorizonEnvironmentChildCell();
    this.trackPropsChild = new TrackPropsChildCell();
    this.craftFleetChild = new CraftFleetChildCell(QUALITY_PROFILES.high.visibleParticles);
    this.postFxChild = new PostFxWatchdogChildCell();

    this.childKernel.register(this.horizonChild);
    this.childKernel.register(this.trackPropsChild);
    this.childKernel.register(this.craftFleetChild);
    this.childKernel.register(this.postFxChild);
    this.childKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    await this.childKernel.initAll(context);
    this.qualityTier = context.session.getSaveData().settings.qualityTier;
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 720;
    const width = Math.max(320, context.canvasElement.clientWidth || winW);
    const height = Math.max(240, context.canvasElement.clientHeight || winH);
    this.chaseCam = new ChaseCamera(width / height);
    this.scene.add(this.chaseCam.camera);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: context.canvasElement,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.adaptiveBypassPost = this.detectSoftwareRenderer();

      const effectiveTier: QualityTier = this.adaptiveBypassPost ? 'low' : this.qualityTier;
      this.setupLightingAndEnv();
      this.postFxChild.setup(
        this.renderer,
        this.scene,
        this.chaseCam.camera,
        width,
        height,
        QUALITY_PROFILES[effectiveTier].bloomEnabled,
      );
      this.applyViewportAndQuality(width, height);

      const onLost = (e: Event) => {
        e.preventDefault();
        context.events.emit('renderer.contextLost', {});
        context.commands.dispatch('app.setPauseReason', { reason: 'WEBGL_CONTEXT_LOST', active: true });
      };
      const onRestored = () => {
        context.events.emit('renderer.contextRestored', {});
        context.commands.dispatch('app.setPauseReason', { reason: 'WEBGL_CONTEXT_LOST', active: false });
      };
      context.canvasElement.addEventListener('webglcontextlost', onLost);
      context.canvasElement.addEventListener('webglcontextrestored', onRestored);
      this.cleanupWindowListeners.push(
        () => context.canvasElement.removeEventListener('webglcontextlost', onLost),
        () => context.canvasElement.removeEventListener('webglcontextrestored', onRestored),
      );
    } catch {
      this.webglAvailable = false;
      this.renderer = null;
    }

    this.craftFleetChild.attachToScene(this.scene, this.chaseCam.camera);
    this.craftFleetChild.selectPlayerCraft(context.snapshots.current.craftId);
    this.rebuildWorldForTrack(context.snapshots.current.trackId);

    const onResize = () => {
      const w = typeof window !== 'undefined' ? Math.max(320, window.innerWidth) : 1280;
      const h = typeof window !== 'undefined' ? Math.max(240, window.innerHeight) : 720;
      this.applyViewportAndQuality(w, h);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onResize);
      this.cleanupWindowListeners.push(() => window.removeEventListener('resize', onResize));
    }

    this.unsubs.push(
      context.commands.handle('app.setQualityTier', ({ tier }) => {
        this.qualityTier = tier;
        context.session.updateSettings({ qualityTier: tier });
        const w = typeof window !== 'undefined' ? Math.max(320, window.innerWidth) : 1280;
        const h = typeof window !== 'undefined' ? Math.max(240, window.innerHeight) : 720;
        this.applyViewportAndQuality(w, h);
      }),
      context.events.on('track.ready', ({ trackId }) => {
        if (this.builtTrackId !== trackId) {
          this.rebuildWorldForTrack(trackId);
        }
      }),
      context.events.on('craft.selected', ({ craftId, unlocked }) => {
        if (unlocked) {
          this.craftFleetChild.selectPlayerCraft(craftId);
          this.renderPausedOnce = false;
        }
      }),
      context.events.on('track.repairPad', () => {
        const p = this.craftFleetChild.playerCraft.root.position;
        this.craftFleetChild.thrusterVfx.emitRepairFlash(p.x, p.y, p.z);
      }),
      context.events.on('collision.started', ({ impulse }) => {
        const settings = this.ctx.session.getSaveData().settings;
        this.chaseCam.triggerImpactShake(impulse, settings.reducedMotion || !settings.cameraShake);
        const p = this.craftFleetChild.playerCraft.root.position;
        this.craftFleetChild.thrusterVfx.emitSparks(p.x, p.y, p.z, 18);
      }),
      context.events.on('race.reset', () => this.resetRun()),
    );

    context.events.emit('renderer.ready', { webgl: this.webglAvailable });
  }

  private rebuildWorldForTrack(trackId: TrackId): void {
    const sampler = this.ctx.snapshots.getTrackSampler();
    if (!sampler) return;
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldDispose?.();
      this.worldGroup = null;
      this.worldDispose = null;
      this.worldSetTime = null;
    }

    const cfg = getTrackConfig(trackId);
    const trackLength = this.ctx.snapshots.current.trackLength;
    const effectiveTier: QualityTier = this.adaptiveBypassPost ? 'low' : this.qualityTier;
    const budget = QUALITY_PROFILES[effectiveTier].buildingInstances;

    const segs = 360;
    const samples: TrackSample[] = [];
    for (let i = 0; i <= segs; i++) {
      samples.push(sampler((i / segs) * trackLength));
    }

    const horizonRes = this.horizonChild.build(cfg, samples, sampler, trackLength, budget);
    const propsRes = this.trackPropsChild.build(cfg, samples, sampler, trackLength);

    const root = new THREE.Group();
    root.add(horizonRes.group, propsRes.group);
    this.worldGroup = root;
    this.worldSetTime = (t: number) => {
      horizonRes.setTime(t);
      propsRes.setTime(t);
    };
    this.worldDispose = () => {
      horizonRes.dispose();
      propsRes.dispose();
    };

    this.builtTrackId = trackId;
    this.scene.add(root);

    this.scene.fog = new THREE.FogExp2(cfg.fogHex, cfg.theme === 'warp' ? 0.0022 : 0.0014);
    if (cfg.theme === 'warp' || !this.dawnSkyTex) {
      this.scene.background = new THREE.Color(cfg.fogHex);
    } else {
      this.scene.background = this.dawnSkyTex;
    }
    this.renderPausedOnce = false;
  }

  private detectSoftwareRenderer(): boolean {
    if (!this.renderer) return false;
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      return /swiftshader|llvmpipe|software|basic render/i.test(name);
    } catch {
      return false;
    }
  }

  private setupLightingAndEnv(): void {
    const hemi = new THREE.HemisphereLight(0xaad4ff, 0x1a263d, 0.95);
    const sun = new THREE.DirectionalLight(0xffcf8b, 2.2);
    sun.position.set(140, 180, -240);
    const rim = new THREE.DirectionalLight(0x00d9ff, 0.95);
    rim.position.set(-120, 80, 180);
    this.scene.add(hemi, sun, rim);

    if (!this.renderer) return;
    const loader = new THREE.TextureLoader();
    loader.load('./assets/textures/dawnclouds_equirect.jpg', (tex) => {
      if (this.disposed) {
        tex.dispose();
        return;
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.dawnSkyTex = tex;
      const cfg = getTrackConfig(this.ctx.snapshots.current.trackId);
      if (cfg.theme !== 'warp') {
        this.scene.background = tex;
      }
      if (this.renderer) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envRT = pmrem.fromEquirectangular(tex);
        this.scene.environment = envRT.texture;
        this.envTex = envRT.texture;
        pmrem.dispose();
      }
    });
  }

  private applyViewportAndQuality(width: number, height: number): void {
    const effectiveTier: QualityTier = this.adaptiveBypassPost ? 'low' : this.qualityTier;
    const profile = QUALITY_PROFILES[effectiveTier];
    const isMobile = width <= 820;
    const dprCap = this.adaptiveBypassPost ? 0.75 : isMobile ? profile.maxMobilePixelRatio : profile.maxDesktopPixelRatio;
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.min(rawDpr, dprCap);

    this.chaseCam.resize(width / height);
    if (this.renderer) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
    }
    this.postFxChild.resize(width, height, dpr, profile.bloomEnabled);
    this.renderPausedOnce = false;
    this.ctx.events.emit('renderer.qualityChanged', { tier: effectiveTier, dpr });
  }

  runStage(stage: string, dt: number, alpha = 1): void {
    if (stage !== 'render') return;
    if (this.ctx.pause.isPaused()) {
      if (this.renderPausedOnce) return;
      this.renderPausedOnce = true;
    } else {
      this.renderPausedOnce = false;
    }
    const snap = this.ctx.snapshots.current;
    const sampler = this.ctx.snapshots.getTrackSampler();
    if (!sampler) return;

    this.elapsedVisual += dt;

    const pShip = snap.previousShip;
    const cShip = snap.ship;
    const dist = pShip.distance + (cShip.distance - pShip.distance) * alpha;
    const lat = pShip.lateralOffset + (cShip.lateralOffset - pShip.lateralOffset) * alpha;
    const hover = pShip.hoverOffset + (cShip.hoverOffset - pShip.hoverOffset) * alpha;
    const bank = pShip.bank + (cShip.bank - pShip.bank) * alpha;

    const s = sampler(dist);
    this.tmpRight.set(-s.binormal.x, -s.binormal.y, -s.binormal.z);
    this.tmpUp.set(s.normal.x, s.normal.y, s.normal.z);
    this.tmpFwd.set(s.tangent.x, s.tangent.y, s.tangent.z);
    this.tmpBasis.makeBasis(this.tmpRight, this.tmpUp, this.tmpFwd);

    const playerRoot = this.craftFleetChild.playerCraft.root;
    playerRoot.quaternion.setFromRotationMatrix(this.tmpBasis);
    playerRoot.rotateZ(bank);
    playerRoot.position.set(
      s.position.x + s.binormal.x * lat + s.normal.x * hover,
      s.position.y + s.binormal.y * lat + s.normal.y * hover,
      s.position.z + s.binormal.z * lat + s.normal.z * hover,
    );

    const settings = this.ctx.session.getSaveData().settings;
    this.craftFleetChild.updateFrame(
      snap.rivals,
      sampler,
      this.tmpRight,
      this.tmpFwd,
      cShip.speed,
      cShip.boosting,
      snap.phase === 'MENU',
      snap.phase === 'RACING',
      settings.reducedMotion,
      dt,
    );

    this.worldSetTime?.(this.elapsedVisual);
    this.chaseCam.update(snap, sampler, dt, alpha, settings.reducedMotion, settings.cameraShake);

    const racingBoost = snap.phase === 'RACING' && cShip.boosting && !settings.reducedMotion;
    this.boostVisual = racingBoost ? damp(this.boostVisual, 1, 9, dt) : 0;
    const speedLinesWeight = QUALITY_PROFILES[this.qualityTier].speedLines ? this.boostVisual : 0;

    const useComposer =
      Boolean(this.renderer) &&
      !this.adaptiveBypassPost &&
      QUALITY_PROFILES[this.qualityTier].bloomEnabled;

    if (this.renderer) {
      this.postFxChild.render(
        this.renderer,
        this.scene,
        this.chaseCam.camera,
        useComposer,
        speedLinesWeight,
        this.elapsedVisual,
        dt,
        snap.phase === 'RACING',
        this.ctx.events,
      );
      const info = this.renderer.info;
      this.ctx.diagnostics.updateRendererStats(
        info.memory.geometries,
        info.memory.textures,
        info.programs?.length ?? 0,
        info.render.calls,
      );
      const ds = this.ctx.rootElement.dataset;
      ds.drawCalls = String(info.render.calls);
      ds.geometries = String(info.memory.geometries);
      ds.textures = String(info.memory.textures);
    }
  }

  resetRun(): void {
    this.childKernel.resetAllRuns();
    this.chaseCam.reset();
    this.boostVisual = 0;
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    this.disposed = true;
    for (const u of this.unsubs) u();
    for (const fn of this.cleanupWindowListeners) fn();
    this.unsubs = [];
    this.cleanupWindowListeners = [];

    this.worldDispose?.();
    this.childKernel.disposeAll();
    this.dawnSkyTex?.dispose();
    this.envTex?.dispose();
    this.renderer?.dispose();
  }
}
