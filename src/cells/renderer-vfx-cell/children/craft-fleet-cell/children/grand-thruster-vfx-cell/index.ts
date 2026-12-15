import * as THREE from 'three';
import type { SubCell } from '../../../../../../contracts/kernel';
import { ParticlePoolVfx } from '../../../../effects/ParticlePoolVfx';
import { ThrusterRibbons } from '../../../../effects/ThrusterRibbons';
import manifest from './cell.manifest.json';

export class GrandThrusterVfxCell implements SubCell {
  readonly manifest = manifest;
  readonly sceneGroup = new THREE.Group();
  readonly cameraStreaks: THREE.LineSegments;

  private readonly ribbons = new ThrusterRibbons();
  private particles!: ParticlePoolVfx;
  private readonly streaksMat: THREE.LineBasicMaterial;
  private readonly streakPositions: Float32Array;
  private readonly streakVel = new Float32Array(72);

  constructor(visibleParticles: number) {
    this.particles = new ParticlePoolVfx(visibleParticles);
    this.sceneGroup.add(this.ribbons.group, this.particles.points);

    // Camera-space 3D Velocity Streaks along peripheral tunnel during racing boost
    const count = 72;
    this.streakPositions = new Float32Array(count * 6);
    const geo = new THREE.BufferGeometry();
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
      const rad = 2.6 + (i % 5) * 0.85;
      const z = -2 - (i % 12) * 2.1;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      this.streakPositions[i * 6] = x;
      this.streakPositions[i * 6 + 1] = y;
      this.streakPositions[i * 6 + 2] = z;
      this.streakPositions[i * 6 + 3] = x;
      this.streakPositions[i * 6 + 4] = y;
      this.streakPositions[i * 6 + 5] = z - 2.4;
      this.streakVel[i] = 24 + (i % 7) * 6;
    }
    const attr = new THREE.BufferAttribute(this.streakPositions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    this.streaksMat = new THREE.LineBasicMaterial({
      color: 0x9fefff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.cameraStreaks = new THREE.LineSegments(geo, this.streaksMat);
    this.cameraStreaks.frustumCulled = false;
  }

  setParticles(enabled: boolean): void {
    this.particles.points.visible = enabled;
    if (!enabled) this.particles.reset();
  }

  emitSparks(x: number, y: number, z: number, count = 16): void {
    if (!this.particles.points.visible) return;
    for (let i = 0; i < count; i++) {
      this.particles.emit(
        x,
        y,
        z,
        (Math.random() - 0.5) * 18,
        3 + Math.random() * 10,
        (Math.random() - 0.5) * 18,
        1.0,
        0.65,
        0.12,
        0.42,
      );
    }
  }

  emitRepairFlash(x: number, y: number, z: number): void {
    if (!this.particles.points.visible) return;
    for (let i = 0; i < 16; i++) {
      this.particles.emit(
        x,
        y,
        z,
        (Math.random() - 0.5) * 9,
        2 + Math.random() * 7,
        (Math.random() - 0.5) * 9,
        0.15,
        0.95,
        0.55,
        0.52,
      );
    }
  }

  update(
    shipPos: THREE.Vector3,
    rightVec: THREE.Vector3,
    fwdVec: THREE.Vector3,
    speed: number,
    boosting: boolean,
    isRacing: boolean,
    reducedMotion: boolean,
    dt: number,
  ): void {
    this.ribbons.update(shipPos, rightVec, fwdVec, boosting, isRacing);

    if (this.particles.points.visible && isRacing && (boosting || speed > 55)) {
      this.particles.emit(
        shipPos.x - fwdVec.x * 2.5 + (Math.random() - 0.5) * 0.7,
        shipPos.y - fwdVec.y * 2.5 + (Math.random() - 0.5) * 0.25,
        shipPos.z - fwdVec.z * 2.5 + (Math.random() - 0.5) * 0.7,
        -fwdVec.x * 14,
        -fwdVec.y * 14,
        -fwdVec.z * 14,
        boosting ? 0.15 : 0.1,
        boosting ? 0.92 : 0.72,
        1.0,
        boosting ? 0.45 : 0.25,
      );
    }
    if (this.particles.points.visible) this.particles.update(dt);

    const showStreaks = isRacing && boosting && !reducedMotion;
    this.cameraStreaks.visible = showStreaks;
    if (showStreaks) {
      this.streaksMat.opacity = 0.28;
      const arr = this.streakPositions;
      const len = 2.6;
      for (let i = 0; i < 72; i++) {
        const dz = this.streakVel[i]! * dt * 2.1;
        const z0 = (arr[i * 6 + 2] ?? -10) + dz;
        const z1 = (arr[i * 6 + 5] ?? -12.4) + dz;
        arr[i * 6 + 2] = z0;
        arr[i * 6 + 5] = z1;
        if (z0 > 0.5) {
          const z = -26 - Math.random() * 10;
          arr[i * 6 + 2] = z;
          arr[i * 6 + 5] = z - len;
        }
      }
      this.cameraStreaks.geometry.attributes['position']!.needsUpdate = true;
    } else {
      this.streaksMat.opacity = 0;
    }
  }

  resetRun(): void {
    this.particles.reset();
    this.ribbons.reset();
    this.cameraStreaks.visible = false;
  }

  dispose(): void {
    this.particles.dispose();
    this.ribbons.dispose();
    this.cameraStreaks.geometry.dispose();
    this.streaksMat.dispose();
  }
}
