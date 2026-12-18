import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../../../config/trackLayoutConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { TrackSample } from '../../../../../../contracts/simulation';
import { createSeededRandom } from '../../../../../../shared/math/mathUtils';
import { createFractalWorldMaterials } from '../../../../shaders/FractalWorldShaders';
import manifest from './cell.manifest.json';

export interface MountainsBuild {
  readonly group: THREE.Group;
  setTime: (t: number) => void;
  dispose: () => void;
}

export class GrandMountainsCell implements SubCell {
  readonly manifest = manifest;

  build(
    trackCfg: TrackConfigEntry,
    samples: readonly TrackSample[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    trackLength: number,
    buildingBudget: number,
  ): MountainsBuild {
    const group = new THREE.Group();
    const disposables: (() => void)[] = [];
    const shaders = createFractalWorldMaterials(
      trackCfg.barrierHex,
      trackCfg.fogHex,
      trackCfg.barrierHex,
      trackCfg.theme,
    );
    disposables.push(() => {
      shaders.buildingMat.dispose();
      shaders.floorMat.dispose();
      shaders.barrierMat.dispose();
    });

    const dummy = new THREE.Object3D();
    const rng = createSeededRandom(20261214);

    // 1. Stepped Dark Obsidian Arcology Skyscrapers
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    disposables.push(() => unitBoxGeo.dispose());
    const placements: { x: number; y: number; z: number; sx: number; sy: number; sz: number; col: THREE.Color }[] = [];

    for (let i = 0; i < buildingBudget * 3 && placements.length < buildingBudget; i++) {
      const x = -460 + rng() * 1160;
      const z = -660 + rng() * 1340;
      const tier = i % 3;
      const width = 16 + rng() * 24;
      const minClearance = 48 + width * 0.8;

      let tooClose = false;
      for (let k = 0; k < samples.length; k += 3) {
        const s = samples[k]!;
        if (Math.hypot(x - s.position.x, z - s.position.z) < minClearance) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Keep an open vista across the starting straight. Leave the skyline
      // tallest on either side of the sunset.
      const horizon = z > 0 && Math.abs(x + z * 0.68) < z * 0.54;
      if (z>0 && x<0 && Math.hypot(x,z)<165)continue;
      const h = horizon ? 48 + rng() * 34 : tier === 0 ? 86 + rng() * 95 : tier === 1 ? 52 + rng() * 76 : 38 + rng() * 44;
      const baseCol =
        trackCfg.theme === 'warp'
          ? new THREE.Color(0x09101d)
          : tier === 0
            ? new THREE.Color(0x0d182b)
            : new THREE.Color(0x13223b);

      placements.push({ x, y: -38 + h * 0.5, z, sx: width, sy: h, sz: width, col: baseCol });
      if (!horizon && tier === 0 && placements.length < buildingBudget) {
        const topH = h * 0.34;
        if (placements.length + 2 < buildingBudget) {
          placements.push({ x, y: -38 + h + topH, z, sx: width * 0.11, sy: topH * 0.6, sz: width * 0.11, col: baseCol });
          placements.push({ x, y: -38 + h * 0.9, z, sx: width * 1.13, sy: 3, sz: width * 1.13, col: baseCol });
        }
        placements.push({
          x,
          y: -38 + h + topH * 0.5,
          z,
          sx: width * 0.54,
          sy: topH,
          sz: width * 0.54,
          col: new THREE.Color(0x182b48),
        });
      }
    }

    const cityInst = new THREE.InstancedMesh(unitBoxGeo, shaders.buildingMat, Math.max(1, placements.length));
    placements.forEach((p, idx) => {
      dummy.quaternion.identity();
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      cityInst.setMatrixAt(idx, dummy.matrix);
      cityInst.setColorAt(idx, p.col);
    });
    cityInst.instanceMatrix.needsUpdate = true;
    if (cityInst.instanceColor) cityInst.instanceColor.needsUpdate = true;
    group.add(cityInst);

    // 2. Low-Poly Perimeter Horizon Mountain Peaks (ConeGeometry 4-sided pyramid ridges)
    const mtnGeo = new THREE.ConeGeometry(1, 1, 4);
    const mtnMat = new THREE.MeshStandardMaterial({
      color: trackCfg.theme === 'warp' ? 0x0b1024 : 0x13162b,
      roughness: 0.72,
      metalness: 0.35,
    });
    disposables.push(() => {
      mtnGeo.dispose();
      mtnMat.dispose();
    });
    const mtnCount = 36;
    const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
    for (let i = 0; i < mtnCount; i++) {
      const ang = (i / mtnCount) * Math.PI * 2;
      const radius = 820 + rng() * 140;
      const h = 30 + rng() * 55;
      const w = 160 + rng() * 240;
      dummy.position.set(140 + Math.cos(ang) * radius, -34 + h * 0.42, Math.sin(ang) * radius);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      mtnInst.setMatrixAt(i, dummy.matrix);
    }
    mtnInst.instanceMatrix.needsUpdate = true;
    group.add(mtnInst);
    disposables.push(() => cityInst.dispose(), () => mtnInst.dispose());

    // 3. Trackside 6-Sided Obsidian Light Spires + Thin Hex Collars
    const spireGeo = new THREE.CylinderGeometry(0.15, 1.3, 22, 6);
    const spireRingGeo = new THREE.TorusGeometry(1.9, 0.14, 6, 6);
    spireRingGeo.rotateX(Math.PI / 2);
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x0b1526, metalness: 0.88, roughness: 0.18 });
    const collarMat = new THREE.MeshBasicMaterial({ color: trackCfg.crystalHex });
    disposables.push(() => {
      spireGeo.dispose();
      spireRingGeo.dispose();
      spireMat.dispose();
      collarMat.dispose();
    });

    const spireCount = Math.min(32, Math.max(12, Math.floor(buildingBudget / 14)));
    const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    const collarInst = new THREE.InstancedMesh(spireRingGeo, collarMat, spireCount);
    for (let i = 0; i < spireCount; i++) {
      const s = sampler(((i+.5) / spireCount) * trackLength);
      const side = i === 0 ? -1 : i % 2 === 0 ? 1 : -1;
      const offset = 26 + rng() * 14;
      const px = s.position.x + s.binormal.x * side * offset;
      const py = s.position.y - 2 + rng() * 8;
      const pz = s.position.z + s.binormal.z * side * offset;
      dummy.quaternion.identity();
      dummy.position.set(px, py, pz);
      dummy.scale.set(1, 0.8 + rng() * 0.9, 1);
      dummy.updateMatrix();
      spireInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, py + 5.5, pz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      collarInst.setMatrixAt(i, dummy.matrix);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    collarInst.instanceMatrix.needsUpdate = true;
    group.add(spireInst, collarInst);
    disposables.push(() => spireInst.dispose(), () => collarInst.dispose());

    // 4. Floor Plane (Cloud Sea or Obsidian Cyber Grid)
    const seaGeo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMesh = new THREE.Mesh(seaGeo, shaders.floorMat);
    seaMesh.position.set(120, -24, 0);
    disposables.push(() => seaGeo.dispose());
    group.add(seaMesh);

    return {
      group,
      setTime: (t: number) => shaders.setTime(t),
      dispose: () => {
        for (const fn of disposables) fn();
      },
    };
  }
}
