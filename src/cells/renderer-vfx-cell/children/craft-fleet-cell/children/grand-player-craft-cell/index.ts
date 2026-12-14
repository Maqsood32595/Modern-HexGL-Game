import * as THREE from 'three';
import { getCraftSpec } from '../../../../../../config/gameConfig';
import type { SubCell } from '../../../../../../contracts/kernel';
import type { CraftId } from '../../../../../../contracts/simulation';
import { loadNormalizedGlbClone } from '../../../../resources/GlbAssetCache';
import { buildBeveledCraftHull } from '../../../../resources/ProceduralCraftMesh';
import manifest from './cell.manifest.json';

export class GrandPlayerCraftCell implements SubCell {
  readonly manifest = manifest;
  readonly root = new THREE.Group();

  private readonly hullSlot = new THREE.Group();
  private readonly thrusterGlowLeft: THREE.Mesh;
  private readonly thrusterGlowRight: THREE.Mesh;
  private activeCraftId: CraftId | null = null;
  private proceduralCleanup: (() => void)[] = [];
  private disposed = false;
  private loadGeneration = 0;

  constructor() {
    const plumeGeo = new THREE.ConeGeometry(0.28, 1.4, 12);
    plumeGeo.rotateX(-Math.PI / 2);
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.85,
    });
    this.thrusterGlowLeft = new THREE.Mesh(plumeGeo, plumeMat);
    this.thrusterGlowLeft.position.set(-0.52, 0.06, -2.75);
    this.thrusterGlowRight = new THREE.Mesh(plumeGeo, plumeMat);
    this.thrusterGlowRight.position.set(0.52, 0.06, -2.75);
    this.root.add(this.hullSlot, this.thrusterGlowLeft, this.thrusterGlowRight);
  }

  selectCraft(craftId: CraftId): void {
    if (this.activeCraftId === craftId) return;
    this.activeCraftId = craftId;
    const gen = ++this.loadGeneration;

    this.clearCurrentHull();
    const spec = getCraftSpec(craftId);
    const fallbackHull = buildBeveledCraftHull(spec, this.proceduralCleanup);
    this.hullSlot.add(fallbackHull);

    void loadNormalizedGlbClone(spec.glbUrl, 6.4).then((glbModel) => {
      if (this.disposed || gen !== this.loadGeneration || !glbModel) return;
      fallbackHull.visible = false;
      this.hullSlot.add(glbModel);
    });
  }

  private clearCurrentHull(): void {
    this.hullSlot.clear();
    for (const fn of this.proceduralCleanup) fn();
    this.proceduralCleanup = [];
  }

  updateEffects(speed: number, boosting: boolean): void {
    const scaleZ = 0.65 + (speed / 120) * 0.9 + (boosting ? 0.95 : 0);
    const jitter = 0.92 + Math.random() * 0.16;
    this.thrusterGlowLeft.scale.set(boosting ? 1.3 : 1, boosting ? 1.3 : 1, scaleZ * jitter);
    this.thrusterGlowRight.scale.set(boosting ? 1.3 : 1, boosting ? 1.3 : 1, scaleZ * jitter);
  }

  dispose(): void {
    this.disposed = true;
    this.clearCurrentHull();
    this.thrusterGlowLeft.geometry.dispose();
    (this.thrusterGlowLeft.material as THREE.Material).dispose();
  }
}
