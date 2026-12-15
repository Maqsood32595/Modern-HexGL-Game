import * as T from 'three';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { TrackSample } from '../../../../contracts/simulation';
import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import manifest from './cell.manifest.json';

const capacity = 192;
function buffer(n: number) {
  return new T.InstancedBufferAttribute(new Float32Array(capacity * n), n).setUsage(T.DynamicDrawUsage);
}

// One quad per ember. The head follows a world-space ballistic trajectory.
// Its streak follows motion relative to the chase camera during the exposure.
export class WallSparksCell implements SubCell {
  readonly manifest = manifest;
  private readonly starts = buffer(3);
  private readonly velocities = buffer(3);
  private readonly relative = buffer(3);
  private readonly life = buffer(4);
  private readonly clock = {value: 0};
  private readonly geometry = new T.InstancedBufferGeometry();
  private readonly shader = new T.ShaderMaterial({
    uniforms: {now: this.clock}, transparent: true, depthWrite: false,
    side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `
      uniform float now;
      attribute vec3 origin, velocity, motion;
      attribute vec4 spark;
      varying vec2 coord;
      varying float heat;
      void main() {
        coord = position.xy;
        float age = now - spark.x;
        if (age < 0. || age >= spark.y) {
          gl_Position = vec4(2.,2.,2.,1.);
          heat = 0.;
          return;
        }
        heat = 1. - age/spark.y;
        vec3 gravity = vec3(0., -24., 0.);
        vec3 head = origin + velocity*age + gravity*(.5*age*age);
        vec3 sweep = (motion + gravity*age) * spark.z;
        vec3 v = (modelViewMatrix * vec4(head,1.)).xyz;
        vec3 dir = mat3(modelViewMatrix)*sweep;
        vec2 axis = normalize(dir.xy*(-v.z) + v.xy*dir.z + vec2(.00001));
        v -= dir*(1.-position.x);
        v.xy += vec2(-axis.y,axis.x)*position.y*spark.w*(.4+.6*heat);
        gl_Position = projectionMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying float heat;
      void main() {
        float core = 1.-abs(coord.y);
        float brightness = core * smoothstep(0.,.8,coord.x);
        vec3 hot = mix(vec3(1.,.12,.008),vec3(1.,.82,.34),heat*heat);
        hot += vec3(.85,.6,.54)*pow(brightness,3.)*heat;
        gl_FragColor = vec4(hot, min(1.,brightness*heat*2.3));
      }`,
  });
  readonly mesh = new T.Mesh(this.geometry, this.shader);
  private readonly cleanup: (() => void)[] = [];
  private ctx!: CellContext;
  private cursor = 0;
  private until = 0;
  private side = 1;
  private impact = 0;
  private contact = 0;
  private remainder = 0;
  private cooldown = 0;

  constructor() {
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3));
    this.geometry.setIndex([0,1,2,0,2,3]);
    this.geometry.setAttribute('origin',this.starts);
    this.geometry.setAttribute('velocity',this.velocities);
    this.geometry.setAttribute('motion',this.relative);
    this.geometry.setAttribute('spark',this.life);
    this.geometry.instanceCount = 0;
    this.shader.forceSinglePass = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
  }

  init(ctx: CellContext): void {
    this.ctx = ctx;
    this.cleanup.push(
      ctx.events.on('ship.contact', hit => {
        const snap = ctx.snapshots.current;
        if (!snap.rules.shipSparks || snap.phase !== 'RACING') return;
        const surface = ctx.snapshots.getTrackSampler()!(hit.distance);
        const scale = ctx.session.getSaveData().settings.reducedMotion ? .25 : 1;
        const count = Math.ceil(Math.min(64, 24 + 2 * hit.impulse) * scale);
        this.emit(surface, snap.ship.speed, count, hit.impulse, hit);
      }),
      ctx.events.on('collision.started', ({side,impulse}) => {
        if (!sliceEnabled(ctx.session.getSaveData().slices,'wallSparks')) return;
        if (this.side !== side) this.cooldown = 0;
        this.side = side;
        this.impact = Math.max(this.impact, impulse);
        // Bridge the short gaps between successive physics rebounds.
        this.contact = .068;
      }),
      ctx.events.on('endless.advanced', () => this.resetRun()),
    );
  }

  update(s: TrackSample, dt: number): void {
    const snap = this.ctx.snapshots.current;
    const save = this.ctx.session.getSaveData();
    if (snap.phase === 'PAUSED') return;
    const wall = sliceEnabled(save.slices,'wallSparks');
    if ((!wall && !snap.rules.shipSparks) || snap.phase !== 'RACING') {
      if (this.mesh.visible || this.contact > 0) this.resetRun();
      return;
    }
    this.clock.value += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const speed = snap.ship.speed;
    if (wall && snap.wallContact) {
      this.side = Math.sign(snap.ship.lateralOffset) || this.side;
      this.contact = .068;
    }
    const scraping = wall && this.contact > 0;
    const impact = this.impact;
    const burst = impact > 0 && this.cooldown === 0;
    this.impact = 0;
    this.contact = Math.max(0, this.contact - dt);
    if (scraping) {
      const scale = save.settings.reducedMotion ? .25 : 1;
      this.remainder += Math.min(.05,dt) * Math.min(270, 115+speed*2.1) * scale;
      if (burst) {
        this.remainder += Math.min(46, 10+impact*2.4)*scale;
        this.cooldown = .18;
      }
      const count = Math.floor(this.remainder);
      this.remainder -= count;
      if (count) this.emit(s, speed, count, burst ? impact : 0);
    }
    this.mesh.visible = this.until > this.clock.value;
  }

  private emit(s: TrackSample, speed: number, count: number, impulse: number,
    hit?: {offset: number; side: number}): void {
    const {position:p, binormal:b, tangent:f, normal:n} = s;
    const kick = Math.min(1, impulse/14);
    for (let i=0; i<count; i++) {
      const k = this.cursor++ % capacity;
      const edge = hit ? hit.offset : this.side*(s.halfWidth-.12-Math.random()*.12);
      const height = .94+Math.random()*.42;
      const aft = hit ? Math.random() * .7 : 1.12+Math.random()*.98;
      this.starts.setXYZ(k, p.x+b.x*edge+n.x*height-f.x*aft,
        p.y+b.y*edge+n.y*height-f.y*aft, p.z+b.z*edge+n.z*height-f.z*aft);
      const along = speed*((hit ? .32 : .12)+Math.random()*.48);
      const inward = hit ? hit.side * (Math.random() - .5) * (18 + 14*kick) : -this.side*(.4+Math.random()*(6+8*kick));
      const rise = -1.8 + Math.random()*(9+6*kick);
      const x = f.x*along + b.x*inward + n.x*rise;
      const y = f.y*along + b.y*inward + n.y*rise;
      const z = f.z*along + b.z*inward + n.z*rise;
      this.velocities.setXYZ(k,x,y,z);
      this.relative.setXYZ(k,x-f.x*speed,y-f.y*speed,z-f.z*speed);
      const ttl = .08 + Math.random()*.23;
      this.life.setXYZW(k,this.clock.value-Math.random()*.014,ttl,.007+Math.random()*.019,.016+Math.random()*.036);
      this.until = Math.max(this.until, this.clock.value + ttl);
    }
    this.geometry.instanceCount = Math.min(capacity,this.cursor);
    this.starts.needsUpdate = this.velocities.needsUpdate = this.relative.needsUpdate = this.life.needsUpdate = true;
  }

  resetRun(): void {
    this.cursor = this.until = this.impact = this.contact = this.cooldown = this.remainder = 0;
    this.mesh.visible = false;
    this.geometry.instanceCount = 0;
  }

  dispose(): void {
    for (const off of this.cleanup.splice(0)) off();
    this.geometry.dispose();
    this.shader.dispose();
  }
}
