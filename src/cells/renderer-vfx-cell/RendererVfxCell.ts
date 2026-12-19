import { WallSparksCell } from './children/wall-sparks-cell';
import { sliceEnabled } from '../../kernel/SliceSwitches';
import * as THREE from 'three';
import { QUALITY_PROFILES } from '../../config/gameConfig';
import { getTrackConfig, circuits } from '../../config/trackLayoutConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { QualityTier, TrackId, TrackSample } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import { damp } from '../../shared/math/mathUtils';
import { ChaseCamera } from './camera/ChaseCamera';
import manifest from './cell.manifest.json';
import { CraftFleetChildCell } from './children/craft-fleet-cell';
import { HorizonEnvironmentChildCell } from './children/horizon-environment-cell';
import { PostFxWatchdogChildCell } from './children/postfx-watchdog-cell';
import { ShowroomCell } from './children/showroom-cell';
import { TrackPropsChildCell } from './children/track-props-cell';

interface CircuitWorld {
  root: THREE.Group;
  fog: THREE.FogExp2;
  setTime: (t:number)=>void;
  dispose: ()=>void;
}

export class RendererVfxCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private chaseCam!: ChaseCamera;

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly wallSparks = new WallSparksCell();
  private readonly showroom = new ShowroomCell();
  private horizonChild!: HorizonEnvironmentChildCell;
  private trackPropsChild!: TrackPropsChildCell;
  private craftFleetChild!: CraftFleetChildCell;
  private postFxChild!: PostFxWatchdogChildCell;

  private worldGroup: THREE.Group | null = null;
  private readonly worlds = new Map<TrackId,CircuitWorld>();
  private preparedTier?: QualityTier;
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
  private readonly hoverShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 9.4).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 tex;
        void main() { tex = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec2 tex;
        void main() {
          vec2 xy = tex * 2. - 1.;
          float shade = 1. - smoothstep(.16,1.,length(xy));
          float glow = exp(-8.*dot(xy-vec2(0.,.64),xy-vec2(0.,.64)));
          gl_FragColor = vec4(vec3(.01,.025,.082)+vec3(.02,.52,.95)*glow,shade*.78);
        }`,
    }),
  );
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
    this.childKernel.register(this.showroom);
    this.childKernel.register(this.wallSparks);
    this.childKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    if (context.featureScene) context.featureScene.scene = this.scene;
    await this.childKernel.initAll(context);
    this.qualityTier = context.session.getSaveData().settings.qualityTier;
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 720;
    const width = Math.max(320, context.canvasElement.clientWidth || winW);
    const height = Math.max(240, context.canvasElement.clientHeight || winH);
    this.chaseCam = new ChaseCamera(width / height);
    this.scene.add(this.chaseCam.camera, this.hoverShadow, this.wallSparks.mesh);

    try {
      if (typeof context.canvasElement.getContext !== 'function') throw new Error('Headless canvas');
      this.renderer = new THREE.WebGLRenderer({
        canvas: context.canvasElement,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.info.autoReset = false;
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
    // Wait for the enabled slices before building the first track.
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
        this.postFxChild.retryQuality();
        context.session.updateSettings({ qualityTier: tier });
        const w = typeof window !== 'undefined' ? Math.max(320, window.innerWidth) : 1280;
        const h = typeof window !== 'undefined' ? Math.max(240, window.innerHeight) : 720;
        this.applyViewportAndQuality(w, h);
        this.rebuildWorldForTrack(this.ctx.snapshots.current.trackId);
      }),
      context.events.on('storage.loaded', ({ settings }) => {
        if (this.qualityTier !== settings.qualityTier) {
          this.qualityTier = settings.qualityTier;
          onResize();
          this.rebuildWorldForTrack(this.ctx.snapshots.current.trackId);
        }
        this.craftFleetChild.selectPlayerCraft(this.ctx.snapshots.current.craftId);
      }),
      context.events.on('endless.advanced', () => {
        if (!context.snapshots.current.rules.smoothTransitions) this.chaseCam.reset();
        this.craftFleetChild.thrusterVfx.resetRun();
      }),
      context.events.on('application.ready',()=>{
        if(!this.builtTrackId)this.rebuildWorldForTrack(context.snapshots.current.trackId);
      }),
      context.events.on('course.changed',()=>{
        this.disposeWorlds();
        this.rebuildWorldForTrack(context.snapshots.current.trackId);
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
      }),
      context.events.on('ship.contact', ({ impulse }) => {
        const settings = this.ctx.session.getSaveData().settings;
        this.chaseCam.triggerImpactShake(impulse, settings.reducedMotion || !settings.cameraShake);
      }),
      context.events.on('race.reset', () => {
        this.resetRun();
        this.craftFleetChild.thrusterVfx.setParticles(sliceEnabled(context.session.getSaveData().slices, 'particles'));
      }),
    );

    context.events.emit('renderer.ready', { webgl: this.webglAvailable });
  }

  private disposeWorlds(keep?:TrackId): void {
    for (const [id,world] of this.worlds) {
      if (id === keep) continue;
      world.root.removeFromParent();
      world.dispose();
      this.worlds.delete(id);
    }
  }

  private rebuildWorldForTrack(trackId: TrackId): void {
    const tier = this.adaptiveBypassPost ? 'low' : this.qualityTier;
    const snap = this.ctx.snapshots.current;
    const reuse = snap.endless && snap.rules.smoothTransitions;
    if (this.preparedTier !== tier) {
      this.disposeWorlds();
      this.preparedTier = tier;
    } else if (!reuse) {
      this.disposeWorlds(trackId);
    }
    const world = this.worlds.get(trackId) ?? this.buildWorld(trackId,tier);
    if (!world) return;
    this.worldGroup?.removeFromParent();
    this.worldGroup = world.root;
    this.worldSetTime = world.setTime;
    this.builtTrackId = trackId;
    this.scene.add(world.root);
    this.scene.fog = world.fog;
    this.renderPausedOnce = false;
  }

  private prepareNext(): void {
    const snap = this.ctx.snapshots.current;
    if (!snap.endless || !snap.rules.smoothTransitions || !this.renderer) return;
    const tracks=circuits(snap.rules);
    const first=tracks.findIndex(t=>t.id===snap.trackId);
    const id=tracks[(first+1)%tracks.length]!.id;
    if (this.worlds.has(id)) return;
    // Keep the crossing itself free of world creation and disposal.
    if (snap.phase==='RACING' && snap.ship.distance<90) return;
    this.disposeWorlds(snap.trackId);
    const world = this.buildWorld(id,this.preparedTier ?? this.qualityTier);
    if (world) world.root.traverse(obj=>{
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        for (const tex of [obj.material.map,obj.material.normalMap,obj.material.roughnessMap]) {
          if (tex) this.renderer!.initTexture(tex);
        }
      }
    });
  }

  private buildWorld(trackId:TrackId,tier:QualityTier): CircuitWorld | undefined {
    const course = this.ctx.snapshots.course?.(trackId);
    if (!course) return;
    const sampler = course.sample.bind(course);
    const cfg = getTrackConfig(trackId);
    const trackLength = course.length;
    const budget = QUALITY_PROFILES[tier].buildingInstances;

    const segs = 360;
    const samples: TrackSample[] = [];
    for (let i = 0; i <= segs; i++) {
      samples.push(sampler((i / segs) * trackLength));
    }

    const horizonRes = this.horizonChild.build(cfg, samples, sampler, trackLength, budget);
    const propsRes = this.trackPropsChild.build(cfg, samples, sampler, trackLength);

    const root = new THREE.Group();
    root.add(horizonRes.group, propsRes.group);
    const structures=this.ctx.snapshots.current.rules.landmarks?.(trackId,samples);
    if(structures) root.add(structures);
    const haze = { dawn: 0xb89dbb, orbital: 0x9988de, edge: 0xeb686b, warp: 0x14567d };
    const world:CircuitWorld = {
      root, fog:new THREE.FogExp2(cfg.customHaze ? cfg.fogHex : haze[cfg.theme], cfg.theme === 'warp' ? 0.0034 : 0.00245),
      setTime(t) { horizonRes.setTime(t); propsRes.setTime(t); },
      dispose() { horizonRes.dispose(); propsRes.dispose();
        if(structures){
          structures.geometry.dispose();
          for(const m of [structures.material].flat()) m.dispose();
          structures.dispose();
        } },
    };
    this.worlds.set(trackId,world);
    return world;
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
    const sun = new THREE.DirectionalLight(0xffdcc2, 3.25);
    sun.position.set(140, 180, -240);
    const rim = new THREE.DirectionalLight(0x58dbff, 1.65);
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
    const pixelBudget = this.adaptiveBypassPost ? 360_000 : effectiveTier === 'low' ? 800_000 : effectiveTier === 'medium' ? 1_250_000 : 2_100_000;
    const dprCap = Math.min(Math.sqrt(pixelBudget / (width * height)), isMobile ? profile.maxMobilePixelRatio : profile.maxDesktopPixelRatio);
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
    if (this.showroom.active && this.renderer) {
      this.showroom.render(this.renderer, this.scene.environment, this.dawnSkyTex, dt);
      return;
    }
    const snap = this.ctx.snapshots.current;
    const sampler = this.ctx.snapshots.getTrackSampler();
    if (!sampler) return;

    if (snap.phase==='COUNTDOWN' || snap.phase==='RACING') this.prepareNext();
    this.elapsedVisual += dt;

    const pShip = snap.previousShip;
    const cShip = snap.ship;
    const dist = pShip.distance + (cShip.distance - pShip.distance) * alpha;
    const lat = pShip.lateralOffset + (cShip.lateralOffset - pShip.lateralOffset) * alpha;
    const hover = pShip.hoverOffset + (cShip.hoverOffset - pShip.hoverOffset) * alpha;
    const bank = pShip.bank + (cShip.bank - pShip.bank) * alpha;

    const s = sampler(dist);
    this.wallSparks.update(s, dt);
    this.tmpRight.set(-s.binormal.x, -s.binormal.y, -s.binormal.z);
    this.tmpUp.set(s.normal.x, s.normal.y, s.normal.z);
    this.tmpFwd.set(s.tangent.x, s.tangent.y, s.tangent.z);
    this.tmpBasis.makeBasis(this.tmpRight, this.tmpUp, this.tmpFwd);

    this.craftFleetChild.playerCraft.letters.update(snap.rules.hullName);
    const playerRoot = this.craftFleetChild.playerCraft.root;
    this.craftFleetChild.playerCraft.fittings.sync(playerRoot,snap.craftId,snap.rules.fittings,snap.rules.parts);
    const showcase=snap.phase==='MENU' && snap.rules.showcase;
    const motion=showcase && !this.ctx.session.getSaveData().settings.reducedMotion;
    playerRoot.quaternion.setFromRotationMatrix(this.tmpBasis);
    playerRoot.rotateY(-bank * (cShip.drifting ? 0.82 : 0.3));
    playerRoot.rotateZ(bank);
    if (showcase){
      playerRoot.rotateX(-.095);
      playerRoot.rotateZ(.165+(motion?Math.sin(this.elapsedVisual*1.1)*.04:0));
    }
    playerRoot.position.set(
      s.position.x + s.binormal.x * lat + s.normal.x * hover,
      s.position.y + s.binormal.y * lat + s.normal.y * hover,
      s.position.z + s.binormal.z * lat + s.normal.z * hover,
    );

    if(showcase) playerRoot.position.y+=.24+(motion?Math.sin(this.elapsedVisual*1.5)*.095:0);
    this.hoverShadow.position.copy(playerRoot.position).addScaledVector(this.tmpUp, 0.09 - hover);
    this.hoverShadow.quaternion.setFromRotationMatrix(this.tmpBasis);
    this.hoverShadow.rotateY(-bank * (cShip.drifting ? 0.82 : 0.3));
    this.tmpFwd.set(0, 0, 1).applyQuaternion(playerRoot.quaternion);
    this.tmpRight.set(1, 0, 0).applyQuaternion(playerRoot.quaternion);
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
      alpha,
      showcase,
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

    if (this.renderer && this.webglAvailable) {
      this.renderer.info.reset();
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
      ds.sceneCache = String(this.worlds.size);
      ds.drawCalls = String(info.render.calls);
      ds.geometries = String(info.memory.geometries);
      ds.textures = String(info.memory.textures);
    }
  }

  resetRun(): void {
    if (!this.ctx.snapshots.current.endless && this.builtTrackId) this.disposeWorlds(this.builtTrackId);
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

    this.disposeWorlds();
    this.childKernel.disposeAll();
    this.dawnSkyTex?.dispose();
    this.envTex?.dispose();
    this.hoverShadow.geometry.dispose();
    this.hoverShadow.material.dispose();
    this.renderer?.dispose();
  }
}
