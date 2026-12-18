import type * as THREE from 'three';
import type { CellContext, CellHierarchyNode, SubCell } from '../../../../contracts/kernel';
import type { CraftId, RivalSnapshot, TrackSample } from '../../../../contracts/simulation';
import { ChildKernel } from '../../../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { GrandPlayerCraftCell } from './children/grand-player-craft-cell';
import { GrandRivalFleetCell } from './children/grand-rival-fleet-cell';
import { GrandThrusterVfxCell } from './children/grand-thruster-vfx-cell';

export class CraftFleetChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private readonly grandchildKernel = new ChildKernel<CellContext>(manifest.id, 'child', manifest);
  readonly playerCraft = new GrandPlayerCraftCell();
  readonly rivalFleet = new GrandRivalFleetCell();
  readonly thrusterVfx: GrandThrusterVfxCell;

  constructor(visibleParticles: number) {
    this.thrusterVfx = new GrandThrusterVfxCell(visibleParticles);
  }

  create(): void {
    this.grandchildKernel.register(this.playerCraft);
    this.grandchildKernel.register(this.rivalFleet);
    this.grandchildKernel.register(this.thrusterVfx);
    this.grandchildKernel.createAll();
  }

  attachToScene(scene: THREE.Scene, camera: THREE.Camera): void {
    scene.add(this.playerCraft.root);
    scene.add(this.rivalFleet.group);
    scene.add(this.thrusterVfx.sceneGroup);
    camera.add(this.thrusterVfx.cameraStreaks);
  }

  selectPlayerCraft(craftId: CraftId): void {
    this.playerCraft.selectCraft(craftId);
  }

  updateFrame(
    rivals: readonly RivalSnapshot[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    rightVec: THREE.Vector3,
    fwdVec: THREE.Vector3,
    speed: number,
    boosting: boolean,
    isMenu: boolean,
    isRacing: boolean,
    reducedMotion: boolean,
    dt: number,
    alpha: number,
    showcase=false,
  ): void {
    this.playerCraft.updateEffects(speed, isRacing && boosting,showcase);
    this.rivalFleet.update(rivals, sampler, !isMenu && rivals.length > 0,alpha);
    this.thrusterVfx.update(
      this.playerCraft.root.position,
      rightVec,
      fwdVec,
      speed,
      boosting,
      isRacing,
      reducedMotion,
      dt,
    );
  }

  resetRun(): void {
    this.grandchildKernel.resetAllRuns();
  }

  dispose(): void {
    this.grandchildKernel.disposeAll();
  }

  getSubTree(): CellHierarchyNode {
    return this.grandchildKernel.buildHierarchyNode();
  }
}
