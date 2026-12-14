import * as THREE from 'three';

export class ParticlePoolVfx {
  readonly points: THREE.Points;
  private readonly maxParticles: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly velocities: Float32Array;
  private readonly lifetimes: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private cursor = 0;

  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;

  constructor(maxParticles: number) {
    this.maxParticles = Math.max(40, maxParticles);
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.velocities = new Float32Array(this.maxParticles * 3);
    this.lifetimes = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.lifetimes[i] = 0;
    }

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('color', this.colAttr);

    this.mat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    life = 0.45,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;
    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;
    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;
    this.lifetimes[i] = life;
  }

  reset(): void {
    for (let i = 0; i < this.maxParticles; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.lifetimes[i] = 0;
    }
    this.posAttr.needsUpdate = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.maxParticles; i++) {
      const life = this.lifetimes[i]!;
      if (life <= 0) continue;
      const nextLife = life - dt;
      this.lifetimes[i] = nextLife;
      const i3 = i * 3;
      if (nextLife <= 0) {
        this.positions[i3 + 1] = -9999;
      } else {
        this.positions[i3]! += this.velocities[i3]! * dt;
        this.positions[i3 + 1]! += this.velocities[i3 + 1]! * dt;
        this.positions[i3 + 2]! += this.velocities[i3 + 2]! * dt;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
