import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import * as T from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { garageFleet, getCraftSpec } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { CraftId } from '../../../../contracts/simulation';
import { engineLayout } from '../../../../shared/engineLayout';
import { FittedParts } from '../../../../shared/FittedParts';
import { HullLettering } from '../../resources/HullLettering';
import { loadNormalizedGlbClone } from '../../resources/GlbAssetCache';
import manifest from './cell.manifest.json';
import { buildStage } from './Stage';

export class ShowroomCell implements SubCell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private readonly scene = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(36, 1, .1, 82);
  private readonly turntable = new T.Group();
  private readonly parked = [new T.Group(), new T.Group()];
  private readonly cleanup: (() => void)[] = [];
  private stage?: ReturnType<typeof buildStage>;
  private id: CraftId | null = null;
  private generation = 0;
  private readonly fittings=new FittedParts();
  private focus?:{yaw:number;pitch:number};
  private readonly letters=new HullLettering();
  private yaw = -1.04;
  private pitch = .305;
  private zoom = 1;
  private idle = true;
  private time = 0;
  private viewport = {left: 0, top: 0, width: 0, height: 0};
  private gpu?: WebGPURenderer;
  private disposed = false;
  private gpuPending = false;
  private still = false;
  private animate = true;

  get active(): boolean { return this.id !== null; }

  init(ctx: CellContext): void {
    this.ctx = ctx;
    this.cleanup.push(
      ctx.events.on('garage.preview', ({craftId}) => this.select(craftId)),
      ctx.events.on('garage.fitting', selection=>{
        if(!this.id||this.still)return;
        const {rules}=ctx.snapshots.current;
        if(!rules.fittings)return;
        const settings=ctx.session.getSaveData().settings;
        this.fittings.sync(this.turntable,this.id,rules.fittings,rules.parts,selection?.preview?selection.part:-1);
        if(!selection){this.focus=undefined;return;}
        const part=selection.part;
        this.idle=false;
        const yaw=[-2.60,-2.3,-1.95,-.67,-2.13,-1.39,-.77,-1.82][part]!;
        const pitch=[.28,.83,.39,.72,.58,.69,.52,.92][part]!;
        const delta=yaw-this.yaw;
        this.focus={yaw:this.yaw+Math.atan2(Math.sin(delta),Math.cos(delta)),pitch};
        if(settings.reducedMotion){this.yaw=this.focus.yaw;this.pitch=pitch;this.focus=undefined;}
        else if(selection.installed)this.fittings.highlight();
      }),
      ctx.events.on('garage.viewport', rect => { this.viewport = rect; }),
      ctx.events.on('garage.orbit', input => {
        if (!this.active) return;
        this.focus=undefined;
        if (input.lettering) {
          this.idle=false;
          const delta=-Math.PI-this.yaw;
          const yaw=this.yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
          if(ctx.session.getSaveData().settings.reducedMotion){
            this.yaw=yaw;
            this.pitch=.88;
          }else this.focus={yaw,pitch:.88};
          this.zoom=1.19;
          return;
        }
        if (input.reset) {
          this.resetView();
          return;
        }
        this.idle = false;
        this.yaw += input.yaw ?? 0;
        this.pitch = T.MathUtils.clamp(this.pitch + (input.pitch ?? 0), .04, 1.28);
        this.zoom = T.MathUtils.clamp(this.zoom * (input.zoom ?? 1), .72, 1.82);
      }),
      ctx.events.on('setup.changed', () => {
        if (!sliceEnabled(ctx.session.getSaveData().slices, 'webgpu')) this.releaseGpu();
      }),
      ctx.events.on('slice.changed', () => {
        if (!sliceEnabled(ctx.session.getSaveData().slices, 'webgpu')) this.releaseGpu();
        if (this.id) this.select(this.id);
      }),
      ctx.events.on('phase.changed', ({to}) => {
        if (to !== 'MENU' && this.active) this.select(null);
      }),
    );
  }

  private resetView(): void {
    const named=!!this.ctx.snapshots.current.rules.hullName;
    this.yaw = named ? -2.77 : -1.04;
    this.pitch = named ? .68 : .305;
    this.zoom = 1;
    this.idle = true;
    this.time = 0;
  }

  private select(id: CraftId | null): void {
    const token = ++this.generation;
    this.id = id;
    this.focus=undefined;
    this.fittings.release();
    this.letters.release();
    this.turntable.clear();
    if (this.gpu) this.gpu.domElement.hidden = !id;
    if (!id) {
      delete this.ctx.rootElement.dataset.garageModel;
      delete this.ctx.rootElement.dataset.garageRenderer;
      return;
    }
    const prefs = this.ctx.session.getSaveData().slices;
    this.still = !sliceEnabled(prefs, 'garage3d');
    this.animate = sliceEnabled(prefs, 'autoRotate');
    if (this.still) {
      this.ctx.rootElement.dataset.garageRenderer = 'static';
      this.ctx.rootElement.dataset.garageModel = id;
      this.ctx.events.emit('garage.model', {craftId: id, ready: true});
      return;
    }
    if (!this.stage) {
      this.stage = buildStage();
      this.scene.background = new T.Color(0x071126);
      this.scene.fog = new T.Fog(0x06142c, 15.5, 30);
      this.scene.add(this.stage.group,this.turntable,...this.parked);
    }
    if (sliceEnabled(prefs, 'webgpu') && !this.gpu && !this.gpuPending) void this.tryWebGpu();
    this.resetView();
    const CRAFT_CATALOG=garageFleet(this.ctx.snapshots.current.rules,sliceEnabled(prefs,'tierOrder'));
    const index = CRAFT_CATALOG.findIndex(c => c.id === id);
    const ds = this.ctx.rootElement.dataset;
    ds.garageModel = 'loading';
    void loadNormalizedGlbClone(getCraftSpec(id).glbUrl).then(model => {
      if (token !== this.generation) return;
      if (model && this.stage) {
        this.letters.attach(model,id);
        this.letters.update(this.ctx.snapshots.current.rules.hullName);
        this.turntable.add(model);
        const {rules}=this.ctx.snapshots.current;
        const parts=sliceEnabled(prefs,'workshop')?this.ctx.session.getSaveData().parts?.[id]:undefined;
        this.fittings.sync(this.turntable,id,rules.fittings,parts??[]);
        const { offsets, y, z } = engineLayout(id);
        for (const x of sliceEnabled(prefs, 'engineGlow') ? offsets : []) {
          const glow = new T.Sprite(this.stage.engineGlow);
          glow.position.set(x, y, z - .1);
          glow.scale.setScalar(offsets.length === 1 ? 1.22 : .92);
          this.turntable.add(glow);
        }
      }
      ds.garageModel = model ? id : 'error';
      this.ctx.events.emit('garage.model', { craftId: id, ready: Boolean(model) });
    });
    this.parked.forEach((slot,i) => {
      slot.clear();
      if (!sliceEnabled(prefs, 'parkedFleet')) return;
      const side = i ? 1 : -1;
      slot.position.set(5.5*side,-.19,-6.7);
      slot.rotation.y = -side*.5;
      const other = CRAFT_CATALOG[(index + side + CRAFT_CATALOG.length) % CRAFT_CATALOG.length]!;
      void loadNormalizedGlbClone(other.glbUrl,4.7).then(model => {
        if (token === this.generation && model) slot.add(model);
      });
    });
  }

  // Opt-in only. The WebGL race canvas remains intact even if WebGPU is
  // unavailable, the adapter fails to initialize or the device is lost.
  private async tryWebGpu(): Promise<void> {
    if (!navigator.gpu) return;
    this.gpuPending = true;
    let candidate: WebGPURenderer | undefined;
    try {
      const { WebGPURenderer } = await import('three/webgpu');
      if (this.disposed) return;
      const gpu = candidate = new WebGPURenderer({antialias:true});
      gpu.toneMapping = T.ACESFilmicToneMapping;
      gpu.toneMappingExposure = 1.08;
      await gpu.init();
      if (this.disposed || !sliceEnabled(this.ctx.session.getSaveData().slices, 'webgpu') || !(gpu.backend as {isWebGPUBackend?: boolean}).isWebGPUBackend) {
        gpu.dispose();
        return;
      }
      gpu.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      gpu.domElement.hidden = !this.active;
      this.ctx.canvasElement.after(gpu.domElement);
      this.gpu = gpu;
      gpu.onDeviceLost = () => this.releaseGpu();
    } catch {
      candidate?.dispose();
    } finally {
      this.gpuPending = false;
    }
  }

  private releaseGpu(): void {
    const gpu = this.gpu;
    this.gpu = undefined;
    if (gpu) {
      gpu.onDeviceLost = () => {};
      gpu.domElement.remove();
      gpu.dispose();
    }
  }

  render(renderer:T.WebGLRenderer, env:T.Texture|null, panorama:T.Texture|null, dt:number): void {
    if (this.still) return;
    this.letters.update(this.ctx.snapshots.current.rules.hullName);
    const {width:w, height:h} = renderer.domElement.getBoundingClientRect();
    const v = this.viewport;
    if (!this.stage || !w || !h || !v.width || !v.height) return;
    const distance = 14;
    const pixelsPerUnit = Math.min(v.width/8.45, v.height/5.8) * this.zoom;
    const camera = this.camera;
    camera.fov = T.MathUtils.radToDeg(2*Math.atan(h/(2*pixelsPerUnit*distance)));
    camera.setViewOffset(w,h,w/2-v.left-v.width/2,h/2-v.top-v.height*.47,w,h);
    camera.position.set(0,distance*Math.sin(this.pitch),distance*Math.cos(this.pitch));
    camera.lookAt(0,0,0);
    const reduced = !this.animate || this.ctx.session.getSaveData().settings.reducedMotion;
    if(this.focus){
      const t=1-Math.exp(-10*dt);
      this.yaw+=(this.focus.yaw-this.yaw)*t;
      this.pitch+=(this.focus.pitch-this.pitch)*t;
      if(Math.abs(this.focus.yaw-this.yaw)+Math.abs(this.focus.pitch-this.pitch)<.001)this.focus=undefined;
    }
    this.fittings.frame(dt);
    if (!reduced) this.time += dt;
    if (!reduced && this.idle) this.yaw += dt*.115;
    this.stage.shadow.rotation.y = this.turntable.rotation.y = this.yaw;
    this.stage.engineGlow.opacity = .65 + Math.sin(this.time * 3) * .1;
    this.turntable.position.y = Math.sin(this.time*1.8)*.063;
    if (this.gpu) {
      try {
        const gpu = this.gpu;
        if (gpu.domElement.width !== renderer.domElement.width || gpu.domElement.height !== renderer.domElement.height) {
          gpu.setSize(renderer.domElement.width, renderer.domElement.height, false);
        }
        this.scene.environment = panorama;
        gpu.render(this.scene,camera);
        this.ctx.rootElement.dataset.garageRenderer = 'webgpu';
        return;
      } catch {
        this.releaseGpu();
      }
    }
    this.scene.environment = env;
    this.ctx.rootElement.dataset.garageRenderer = 'webgl2';
    renderer.info.reset();
    renderer.render(this.scene,camera);
    this.ctx.rootElement.dataset.drawCalls = String(renderer.info.render.calls);
  }

  dispose(): void {
    this.disposed = true;
    this.generation++;
    for (const off of this.cleanup) off();
    this.releaseGpu();
    this.fittings.release();
    this.stage?.dispose();
    this.letters.release();
    this.scene.clear();
  }
}
