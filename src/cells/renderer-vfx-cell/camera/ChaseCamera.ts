import * as THREE from 'three';
import { CAMERA_CONFIG } from '../../../config/gameConfig';
import type { RaceSnapshot, TrackSample } from '../../../contracts/simulation';
import { clamp, damp } from '../../../shared/math/mathUtils';

export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private currentFov: number = CAMERA_CONFIG.normalFov;
  private boostFactor = 0;
  private shakeTimeLeft = 0;
  private shakeAmplitude = 0;
  private smoothedBank = 0;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly sampleOut: TrackSample = {
    distance: 0,
    position: { x: 0, y: 0, z: 0 },
    tangent: { x: 0, y: 0, z: 1 },
    normal: { x: 0, y: 1, z: 0 },
    binormal: { x: 1, y: 0, z: 0 },
    curvature: 0,
    halfWidth: 13.5,
    bankAngle: 0,
  };

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA_CONFIG.normalFov, aspect, 0.4, 1800);
  }

  resize(aspect: number): void {
    this.camera.aspect = Math.max(0.2, aspect);
    this.camera.updateProjectionMatrix();
  }

  triggerImpactShake(impulse: number, disableShake: boolean): void {
    if (disableShake) return;
    this.shakeTimeLeft = CAMERA_CONFIG.impactShakeMaxMs / 1000;
    this.shakeAmplitude = clamp(impulse * 0.045, 0.15, 0.65);
  }

  reset(): void {
    this.currentFov = CAMERA_CONFIG.normalFov;
    this.boostFactor = 0;
    this.shakeTimeLeft = 0;
    this.shakeAmplitude = 0;
    this.smoothedBank = 0;
  }

  update(
    snap: Readonly<RaceSnapshot>,
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    dt: number,
    alpha: number,
    reducedMotion: boolean,
    cameraShake = true,
  ): void {
    const prev = snap.previousShip;
    const cur = snap.ship;
    const dist = prev.distance + (cur.distance - prev.distance) * alpha;
    const lat = prev.lateralOffset + (cur.lateralOffset - prev.lateralOffset) * alpha;
    const bank = prev.bank + (cur.bank - prev.bank) * alpha;

    // Hero track-frame rear-left 3/4 view framing skyline, arches & ship clear of right menu card
    if (snap.phase === 'MENU') {
      const s = sampler(0, this.sampleOut);
      const t = performance.now() * 0.00045;
      const yaw = 0.46 + Math.sin(t) * 0.22;
      const distBack = Math.cos(yaw) * 8.6;
      const distLeft = Math.sin(yaw) * 8.6;
      this.tmpPos.set(
        s.position.x - s.tangent.x * distBack - s.binormal.x * distLeft + s.normal.x * 3.1,
        s.position.y - s.tangent.y * distBack - s.binormal.y * distLeft + s.normal.y * 3.1,
        s.position.z - s.tangent.z * distBack - s.binormal.z * distLeft + s.normal.z * 3.1,
      );
      this.tmpLook.set(
        s.position.x + s.tangent.x * 8.0 + s.binormal.x * 1.9 + s.normal.x * 1.4,
        s.position.y + s.tangent.y * 8.0 + s.binormal.y * 1.9 + s.normal.y * 1.4,
        s.position.z + s.tangent.z * 8.0 + s.binormal.z * 1.9 + s.normal.z * 1.4,
      );
      this.camera.position.copy(this.tmpPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.tmpLook);
      return;
    }

    const s = sampler(dist, this.sampleOut);
    const lookSample = sampler(dist + CAMERA_CONFIG.lookAheadDistance);

    // Dynamic FOV (smooth boost attack/decay + speed curve)
    const targetBoost = cur.boosting ? 1 : 0;
    const rate = targetBoost > this.boostFactor ? CAMERA_CONFIG.boostEnterRate : CAMERA_CONFIG.boostExitRate;
    this.boostFactor = damp(this.boostFactor, targetBoost, rate * 3.5, dt);

    const speedRatio = clamp(cur.speed / 100, 0, 1);
    const speedFov = CAMERA_CONFIG.normalFov + (CAMERA_CONFIG.maxSpeedFov - CAMERA_CONFIG.normalFov) * speedRatio;
    const targetFov = reducedMotion
      ? CAMERA_CONFIG.normalFov
      : speedFov + (CAMERA_CONFIG.boostFov - speedFov) * this.boostFactor;

    this.currentFov = damp(this.currentFov, targetFov, 10, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const followDist = CAMERA_CONFIG.followDistance + this.boostFactor * 1.1;
    const followHeight = CAMERA_CONFIG.followHeight - this.boostFactor * 0.25;

    this.tmpPos.set(
      s.position.x + s.binormal.x * lat * 0.86 - s.tangent.x * followDist + s.normal.x * followHeight,
      s.position.y + s.binormal.y * lat * 0.86 - s.tangent.y * followDist + s.normal.y * followHeight,
      s.position.z + s.binormal.z * lat * 0.86 - s.tangent.z * followDist + s.normal.z * followHeight,
    );

    if (this.shakeTimeLeft > 0 && !reducedMotion && cameraShake) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dt);
      const decay = this.shakeTimeLeft / (CAMERA_CONFIG.impactShakeMaxMs / 1000);
      const mag = this.shakeAmplitude * decay;
      this.tmpPos.x += (Math.random() - 0.5) * mag;
      this.tmpPos.y += (Math.random() - 0.5) * mag;
    }

    this.tmpLook.set(
      lookSample.position.x + lookSample.binormal.x * lat * 0.55 + lookSample.normal.x * 1.35,
      lookSample.position.y + lookSample.binormal.y * lat * 0.55 + lookSample.normal.y * 1.35,
      lookSample.position.z + lookSample.binormal.z * lat * 0.55 + lookSample.normal.z * 1.35,
    );

    this.smoothedBank = damp(this.smoothedBank, bank * 0.28, 10, dt);
    this.tmpUp.set(
      s.normal.x + s.binormal.x * Math.sin(this.smoothedBank),
      s.normal.y + s.binormal.y * Math.sin(this.smoothedBank),
      s.normal.z + s.binormal.z * Math.sin(this.smoothedBank),
    ).normalize();

    this.camera.position.copy(this.tmpPos);
    this.camera.up.copy(this.tmpUp);
    this.camera.lookAt(this.tmpLook);
  }
}
