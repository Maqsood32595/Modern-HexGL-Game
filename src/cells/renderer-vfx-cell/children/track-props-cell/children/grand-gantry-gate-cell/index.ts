import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../../../config/trackLayoutConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { TrackSample } from '../../../../../../contracts/simulation';
import { loadNormalizedGlbClone } from '../../../../resources/GlbAssetCache';
import manifest from './cell.manifest.json';

export class GrandGantryGateCell implements SubCell {
  readonly manifest = manifest;

  build(
    trackCfg: TrackConfigEntry,
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    trackLength: number,
  ): { group: THREE.Group; dispose: () => void } {
    const group = new THREE.Group();
    const disposables: (() => void)[] = [];

    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const xVec = new THREE.Vector3();
    const yVec = new THREE.Vector3();
    const zVec = new THREE.Vector3();

    const applySampleBasis = (s: TrackSample) => {
      xVec.set(-s.binormal.x, -s.binormal.y, -s.binormal.z);
      yVec.set(s.normal.x, s.normal.y, s.normal.z);
      zVec.set(s.tangent.x, s.tangent.y, s.tangent.z);
      basis.makeBasis(xVec, yVec, zVec);
      dummy.quaternion.setFromRotationMatrix(basis);
    };

    const startSample = sampler(0);
    const archGroup = new THREE.Group();
    applySampleBasis(startSample);
    archGroup.scale.x = Math.max(1,startSample.halfWidth / 13.5);
    archGroup.quaternion.copy(dummy.quaternion);
    archGroup.position.set(startSample.position.x, startSample.position.y, startSample.position.z);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x111c2d, metalness: 0.85, roughness: 0.25 });
    const laserTrimMat = new THREE.MeshBasicMaterial({ color: trackCfg.barrierHex });
    const goldTrimMat = new THREE.MeshBasicMaterial({ color: trackCfg.boostHex });
    const pillarGeo = new THREE.BoxGeometry(1.5, 13.5, 2.2);
    const beamGeo = new THREE.BoxGeometry(31.5, 1.4, 2.5);
    const trimStripGeo = new THREE.BoxGeometry(0.24, 13.0, 0.24);
    const beamTrimGeo = new THREE.BoxGeometry(30.4, 0.24, 0.24);
    disposables.push(
      () => steelMat.dispose(),
      () => laserTrimMat.dispose(),
      () => goldTrimMat.dispose(),
      () => pillarGeo.dispose(),
      () => beamGeo.dispose(),
      () => trimStripGeo.dispose(),
      () => beamTrimGeo.dispose(),
    );

    const fallbackArch = new THREE.Group();
    const lp = new THREE.Mesh(pillarGeo, steelMat);
    lp.position.set(-14.8, 6.75, 0);
    lp.rotation.z = -0.1;
    const rp = new THREE.Mesh(pillarGeo, steelMat);
    rp.position.set(14.8, 6.75, 0);
    rp.rotation.z = 0.1;
    const topBeam = new THREE.Mesh(beamGeo, steelMat);
    topBeam.position.set(0, 13.4, 0);
    const lTrim = new THREE.Mesh(trimStripGeo, laserTrimMat);
    lTrim.position.set(-13.9, 6.75, 1.12);
    lTrim.rotation.z = -0.1;
    const rTrim = new THREE.Mesh(trimStripGeo, laserTrimMat);
    rTrim.position.set(13.9, 6.75, 1.12);
    rTrim.rotation.z = 0.1;
    const tTrim = new THREE.Mesh(beamTrimGeo, goldTrimMat);
    tTrim.position.set(0, 12.6, 1.26);
    fallbackArch.add(lp, rp, topBeam, lTrim, rTrim, tTrim);
    archGroup.add(fallbackArch);
    group.add(archGroup);

    // Optional upgrade to sculpted Kaggle Track Arch Gate GLB when packaged
    let alive = true;
    void loadNormalizedGlbClone('./assets/props/track_arch_gate.glb', 32).then((glbArch) => {
      if (!alive || !glbArch) return;
      fallbackArch.visible = false;
      glbArch.position.set(0, 6.8, 0);
      archGroup.add(glbArch);
    });

    // Instanced 3-piece Overhead Speed Arches + Under-Track Viaduct Piers
    const archCount = trackCfg.theme === 'warp' ? 18 : 12;
    const strutGeo = new THREE.BoxGeometry(0.85, 11.2, 1.1);
    const spanGeo = new THREE.BoxGeometry(30.0, 0.9, 1.1);
    const spanTrimGeo = new THREE.BoxGeometry(29.4, 0.2, 0.2);
    const bridgePylonGeo = new THREE.BoxGeometry(4.4, 62, 4.4);
    disposables.push(
      () => strutGeo.dispose(),
      () => spanGeo.dispose(),
      () => spanTrimGeo.dispose(),
      () => bridgePylonGeo.dispose(),
    );

    const archLegInst = new THREE.InstancedMesh(strutGeo, steelMat, archCount * 2);
    const archSpanInst = new THREE.InstancedMesh(spanGeo, steelMat, archCount);
    const archGlowInst = new THREE.InstancedMesh(spanTrimGeo, laserTrimMat, archCount);
    const viaductInst = new THREE.InstancedMesh(bridgePylonGeo, steelMat, 28);

    for (let i = 0; i < archCount; i++) {
      const frac = (i + 0.5) / archCount;
      const s = sampler(frac * trackLength);
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const sign = sideIdx === 0 ? -1 : 1;
        const hw = s.halfWidth + 0.6;
        applySampleBasis(s);
        dummy.rotateZ(-sign * 0.16);
        dummy.position.set(
          s.position.x + s.binormal.x * sign * hw + s.normal.x * 5.2,
          s.position.y + s.binormal.y * sign * hw + s.normal.y * 5.2,
          s.position.z + s.binormal.z * sign * hw + s.normal.z * 5.2,
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        archLegInst.setMatrixAt(i * 2 + sideIdx, dummy.matrix);
      }

      applySampleBasis(s);
      dummy.position.set(s.position.x + s.normal.x * 10.6, s.position.y + s.normal.y * 10.6, s.position.z + s.normal.z * 10.6);
      dummy.scale.set(s.halfWidth / 14, 1, 1);
      dummy.updateMatrix();
      archSpanInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.position.x + s.normal.x * 10.05, s.position.y + s.normal.y * 10.05, s.position.z + s.normal.z * 10.05);
      dummy.updateMatrix();
      archGlowInst.setMatrixAt(i, dummy.matrix);
    }
    archLegInst.instanceMatrix.needsUpdate = true;
    archSpanInst.instanceMatrix.needsUpdate = true;
    archGlowInst.instanceMatrix.needsUpdate = true;
    group.add(archLegInst, archSpanInst, archGlowInst);

    for (let i = 0; i < 28; i++) {
      const s = sampler((i / 28) * trackLength);
      dummy.quaternion.identity();
      dummy.position.set(s.position.x, s.position.y - 31.5, s.position.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      viaductInst.setMatrixAt(i, dummy.matrix);
    }
    viaductInst.instanceMatrix.needsUpdate = true;
    group.add(viaductInst);

    return {
      group,
      dispose: () => {
        alive = false;
        for (const mesh of [archLegInst, archSpanInst, archGlowInst, viaductInst]) mesh.dispose();
        for (const fn of disposables) fn();
      },
    };
  }
}
