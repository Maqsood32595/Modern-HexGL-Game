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

    // Shift the frustum instead of pointing the lens away from the hull.
    // This leaves space for the track picker without distorting the craft.
    if (snap.phase === 'MENU') {
      const s = sampler(0, this.sampleOut);
      const aspect = this.camera.aspect;
      const portrait = aspect < 1;
      const show=snap.rules.showcase;
      const yaw = (show?.81:0.76) + (reducedMotion ? 0 : Math.sin(performance.now() * 0.00024) * 0.064);
      const radius = show?(portrait?10.45:Math.max(9.37,16.4/aspect)):portrait ? 10.4 : Math.max(10, 16 / aspect);
      const rear = Math.cos(yaw) * radius;
      const side = Math.sin(yaw) * radius;
      this.tmpPos.set(
        s.position.x - s.tangent.x * rear - s.binormal.x * side,
        s.position.y + 1.15 + radius * (show?.154:.155),
        s.position.z - s.tangent.z * rear - s.binormal.z * side,
      );
      this.tmpLook.set(s.position.x, s.position.y + (show?1.39:1.15), s.position.z);
      this.camera.position.copy(this.tmpPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.tmpLook);
      this.camera.fov = portrait ? 2 * Math.atan(0.41 / aspect) * 180 / Math.PI : 42;
      this.camera.setViewOffset(aspect, 1, portrait ? (show?.027:0) : -(show?.138:.17)*aspect, portrait ? 0.16 : show?.022:-.076, aspect, 1);
      return;
    }
    if (this.camera.view?.enabled) {
      this.camera.fov = this.currentFov;
      this.camera.clearViewOffset();
    }

    const s = sampler(dist, this.sampleOut);
    const lookSample = sampler(dist + CAMERA_CONFIG.lookAheadDistance + (snap.rules.widen ? 4 : 0));

    // Dynamic FOV (smooth boost attack/decay + speed curve)
    const targetBoost = !reducedMotion && cur.boosting ? 1 : 0;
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

    const followDist = CAMERA_CONFIG.followDistance + this.boostFactor * 0.65 + Math.max(0, 1 / this.camera.aspect - 1) * 3.5;
    const followLat = lat * (this.camera.aspect < 1 ? 1 : .86);
    const lookLat = lat * (this.camera.aspect < 1 ? .96 : .55);
    const followHeight = CAMERA_CONFIG.followHeight + (snap.rules.widen ? 1.05 + speedRatio*.45 : -this.boostFactor * 0.25);

    this.tmpPos.set(
      s.position.x + s.binormal.x * followLat - s.tangent.x * followDist + s.normal.x * followHeight,
      s.position.y + s.binormal.y * followLat - s.tangent.y * followDist + s.normal.y * followHeight,
      s.position.z + s.binormal.z * followLat - s.tangent.z * followDist + s.normal.z * followHeight,
    );

    if (this.shakeTimeLeft > 0 && !reducedMotion && cameraShake) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dt);
      const decay = this.shakeTimeLeft / (CAMERA_CONFIG.impactShakeMaxMs / 1000);
      const mag = this.shakeAmplitude * decay;
      if (snap.rules.smoothContact) {
        // Phase-locked, damped recoil instead of a fresh random kick per frame.
        const phase = (1-decay)*Math.PI;
        this.tmpPos.addScaledVector(this.tmpUp.set(s.binormal.x,s.binormal.y,s.binormal.z), Math.sin(phase*3)*mag*.16);
        this.tmpPos.y += Math.sin(phase*2)*mag*.09;
      } else {
        this.tmpPos.x += (Math.random() - 0.5) * mag;
        this.tmpPos.y += (Math.random() - 0.5) * mag;
      }
    }

    this.tmpLook.set(
      lookSample.position.x + lookSample.binormal.x * lookLat + lookSample.normal.x * 1.35,
      lookSample.position.y + lookSample.binormal.y * lookLat + lookSample.normal.y * 1.35,
      lookSample.position.z + lookSample.binormal.z * lookLat + lookSample.normal.z * 1.35,
    );

    this.smoothedBank = damp(this.smoothedBank, reducedMotion ? 0 : bank * 0.24, 10, dt);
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
