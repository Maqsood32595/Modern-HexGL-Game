import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../../../config/trackLayoutConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { TrackSample } from '../../../../../../contracts/simulation';
import {
  createBoostPadShaderMaterial,
  createRepairPadShaderMaterial,
  createTrackPbrMaps,
} from '../../../../resources/ProceduralPbrTextures';
import manifest from './cell.manifest.json';

export class GrandPadTexturesCell implements SubCell {
  readonly manifest = manifest;

  build(
    trackCfg: TrackConfigEntry,
    samples: readonly TrackSample[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    trackLength: number,
  ): { group: THREE.Group; setTime: (t: number) => void; dispose: () => void } {
    const group = new THREE.Group();
    const disposables: (() => void)[] = [];

    const trackPbr = createTrackPbrMaps(trackCfg.barrierHex, trackLength);
    const boostMat = createBoostPadShaderMaterial(trackCfg.boostHex);
    const repairMat = createRepairPadShaderMaterial();
    disposables.push(
      () => trackPbr.dispose(),
      () => boostMat.dispose(),
      () => repairMat.dispose(),
    );

    // 1. Track Deck Ribbon Mesh
    const deckVerts: number[] = [];
    const deckUvs: number[] = [];
    const deckNorms: number[] = [];
    const deckIdx: number[] = [];
    const segs = samples.length - 1;

    for (let i = 0; i <= segs; i++) {
      const s = samples[i]!;
      const uFrac = i / segs;
      const hw = s.halfWidth;
      deckVerts.push(
        s.position.x - s.binormal.x * hw,
        s.position.y - s.binormal.y * hw,
        s.position.z - s.binormal.z * hw,
        s.position.x + s.binormal.x * hw,
        s.position.y + s.binormal.y * hw,
        s.position.z + s.binormal.z * hw,
      );
      deckNorms.push(s.normal.x, s.normal.y, s.normal.z, s.normal.x, s.normal.y, s.normal.z);
      deckUvs.push(0, uFrac, 1, uFrac);
      if (i < segs) {
        const base = i * 2;
        deckIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckVerts, 3));
    deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorms, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUvs, 2));
    deckGeo.setIndex(deckIdx);
    const deckMat = new THREE.MeshStandardMaterial({
      map: trackPbr.map,
      normalMap: trackPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: trackPbr.roughnessMap,
      roughness: 1,
      metalness: 0.52,
      envMapIntensity: 0.95,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(deckGeo, deckMat));
    disposables.push(
      () => deckGeo.dispose(),
      () => deckMat.dispose(),
    );

    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const xVec = new THREE.Vector3();
    const yVec = new THREE.Vector3();
    const zVec = new THREE.Vector3();
    const applyBasis = (s: TrackSample) => {
      xVec.set(-s.binormal.x, -s.binormal.y, -s.binormal.z);
      yVec.set(s.normal.x, s.normal.y, s.normal.z);
      zVec.set(s.tangent.x, s.tangent.y, s.tangent.z);
      basis.makeBasis(xVec, yVec, zVec);
      dummy.quaternion.setFromRotationMatrix(basis);
    };

    const padGeo = new THREE.PlaneGeometry(5.6, 12.2);
    padGeo.rotateX(-Math.PI / 2);
    disposables.push(() => padGeo.dispose());

    // 2. Boost Pads
    if (trackCfg.boostPadFractions.length > 0) {
      const padsInst = new THREE.InstancedMesh(padGeo, boostMat, trackCfg.boostPadFractions.length);
      trackCfg.boostPadFractions.forEach((pad, idx) => {
        const s = sampler(pad.fraction * trackLength);
        applyBasis(s);
        dummy.position.set(
          s.position.x + s.binormal.x * pad.offset + s.normal.x * 0.14,
          s.position.y + s.binormal.y * pad.offset + s.normal.y * 0.14,
          s.position.z + s.binormal.z * pad.offset + s.normal.z * 0.14,
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        padsInst.setMatrixAt(idx, dummy.matrix);
      });
      padsInst.instanceMatrix.needsUpdate = true;
      group.add(padsInst);
      disposables.push(() => padsInst.dispose());
    }

    // 3. Shield Repair Pads (Emerald green healing zone along the circuit)
    if (trackCfg.repairPadFractions.length > 0) {
      const repairInst = new THREE.InstancedMesh(padGeo, repairMat, trackCfg.repairPadFractions.length);
      trackCfg.repairPadFractions.forEach((pad, idx) => {
        const s = sampler(pad.fraction * trackLength);
        applyBasis(s);
        dummy.position.set(
          s.position.x + s.binormal.x * pad.offset + s.normal.x * 0.15,
          s.position.y + s.binormal.y * pad.offset + s.normal.y * 0.15,
          s.position.z + s.binormal.z * pad.offset + s.normal.z * 0.15,
        );
        dummy.scale.set(0.95, 1, 0.9);
        dummy.updateMatrix();
        repairInst.setMatrixAt(idx, dummy.matrix);
      });
      repairInst.instanceMatrix.needsUpdate = true;
      group.add(repairInst);
      disposables.push(() => repairInst.dispose());
    }

    return {
      group,
      setTime: (t: number) => {
        boostMat.uniforms['uTime']!.value = t;
        repairMat.uniforms['uTime']!.value = t;
      },
      dispose: () => {
        for (const fn of disposables) fn();
      },
    };
  }
}
