import * as THREE from 'three';
import { getCraftSpec } from '../../../../../../config/gameConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { CraftId, RivalSnapshot, TrackSample } from '../../../../../../contracts/simulation';
import { loadNormalizedGlbClone } from '../../../../resources/GlbAssetCache';
import { buildBeveledCraftHull } from '../../../../resources/ProceduralCraftMesh';
import manifest from './cell.manifest.json';

const RIVAL_CRAFT_IDS: readonly CraftId[] = ['phantom-x1', 'vortex-s2', 'spectre-r3'];

export class GrandRivalFleetCell implements SubCell {
  readonly manifest = manifest;
  readonly group = new THREE.Group();
  private readonly ships: THREE.Group[] = [];
  private readonly disposables: (() => void)[] = [];
  private disposed = false;

  private readonly basis = new THREE.Matrix4();
  private readonly tmpR = new THREE.Vector3();
  private readonly tmpU = new THREE.Vector3();
  private readonly tmpF = new THREE.Vector3();
  private readonly sampleOut: TrackSample = {
    distance: 0,
    position: { x: 0, y: 0, z: 0 },
    tangent: { x: 0, y: 0, z: 1 },
    normal: { x: 0, y: 1, z: 0 },
    binormal: { x: 1, y: 0, z: 0 },
    curvature: 0,
    halfWidth: 13,
    bankAngle: 0,
  };

  create(): void {
    if (this.ships.length > 0) return;

    const plumeGeo = new THREE.SphereGeometry(0.28, 8, 8);
    this.disposables.push(() => plumeGeo.dispose());

    for (const cid of RIVAL_CRAFT_IDS) {
      const spec = getCraftSpec(cid);
      const root = new THREE.Group();
      const proceduralHull = buildBeveledCraftHull(spec, this.disposables);
      root.add(proceduralHull);

      const plumeMat = new THREE.MeshBasicMaterial({ color: spec.accentHex });
      this.disposables.push(() => plumeMat.dispose());
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(0, 0.08, -2.6);
      root.add(plume);

      this.ships.push(root);
      this.group.add(root);

      void loadNormalizedGlbClone(spec.glbUrl, 5.8).then((glbModel) => {
        if (this.disposed || !glbModel) return;
        proceduralHull.visible = false;
        root.add(glbModel);
      });
    }
  }

  update(
    rivals: readonly RivalSnapshot[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    visible: boolean,
  ): void {
    this.group.visible = visible;
    if (!visible) return;
    for (let i = 0; i < Math.min(rivals.length, this.ships.length); i++) {
      const r = rivals[i]!;
      const mesh = this.ships[i]!;
      const s = sampler(r.distance, this.sampleOut);
      this.tmpR.set(-s.binormal.x, -s.binormal.y, -s.binormal.z);
      this.tmpU.set(s.normal.x, s.normal.y, s.normal.z);
      this.tmpF.set(s.tangent.x, s.tangent.y, s.tangent.z);
      this.basis.makeBasis(this.tmpR, this.tmpU, this.tmpF);
      mesh.quaternion.setFromRotationMatrix(this.basis);
      mesh.rotateZ(r.bank);
      mesh.position.set(
        s.position.x + s.binormal.x * r.lateralOffset + s.normal.x * 1.18,
        s.position.y + s.binormal.y * r.lateralOffset + s.normal.y * 1.18,
        s.position.z + s.binormal.z * r.lateralOffset + s.normal.z * 1.18,
      );
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const fn of this.disposables) fn();
  }
}
