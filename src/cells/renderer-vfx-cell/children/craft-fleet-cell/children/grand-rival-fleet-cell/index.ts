import * as THREE from 'three';
import { getCraftSpec } from '../../../../../../config/gameConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { CraftId, RivalSnapshot, TrackSample } from '../../../../../../contracts/simulation';
import { loadNormalizedGlbClone } from '../../../../resources/GlbAssetCache';
import { buildBeveledCraftHull } from '../../../../resources/ProceduralCraftMesh';
import manifest from './cell.manifest.json';

export class GrandRivalFleetCell implements SubCell {
  readonly manifest = manifest;
  readonly group = new THREE.Group();
  private readonly ships: THREE.Group[] = [];
  private readonly hulls = new Map<CraftId, Promise<THREE.Object3D | null>>();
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

    for (const color of [0xff4c29, 0x00e5ff, 0xa855f7]) {
      const root = new THREE.Group();
      const plumeMat = new THREE.MeshBasicMaterial({ color });
      this.disposables.push(() => plumeMat.dispose());
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(0, 0, -2.86);
      root.add(new THREE.Group(), plume);
      this.ships.push(root);
      this.group.add(root);
    }
  }

  private setHull(root: THREE.Group, id: CraftId): void {
    if (root.userData.craft === id) return;
    root.userData.craft = id;
    const slot = root.children[0]!;
    slot.clear();
    const spec = getCraftSpec(id);
    if (!this.hulls.has(id)) this.hulls.set(id, loadNormalizedGlbClone(spec.glbUrl, 5.8));
    void this.hulls.get(id)!.then(model => {
      if (this.disposed || root.userData.craft !== id || slot.children.length) return;
      slot.add(model?.clone(true) ?? buildBeveledCraftHull(spec, this.disposables));
    });
  }

  update(
    rivals: readonly RivalSnapshot[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    visible: boolean,
  ): void {
    this.group.visible = visible;
    if (!visible) return;
    for (let i = 0; i < this.ships.length; i++) this.ships[i]!.visible = i < rivals.length;
    for (let i = 0; i < Math.min(rivals.length, this.ships.length); i++) {
      const r = rivals[i]!;
      const mesh = this.ships[i]!;
      this.setHull(mesh, r.craftId);
      const plume = mesh.children[1]!;
      plume.scale.set(1, 1, r.plan?.boosting ? 6 : 1);
      plume.position.z = r.plan?.boosting ? -3.95 : -2.86;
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
