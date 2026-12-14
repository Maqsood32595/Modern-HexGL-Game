import type { CellContext, CellHierarchyNode, SubCell } from '../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../contracts/simulation';
import { ChildKernel } from '../../../../kernel/ChildKernel';
import type { BoostPadDef, RepairPadDef } from '../../spline/TrackSpline';
import manifest from './cell.manifest.json';
import { BoostChainGrandchildCell } from './children/boost-chain-cell';
import { RepairPadGrandchildCell } from './children/repair-pad-cell';

export class TriggerPadsChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private readonly grandchildKernel = new ChildKernel<{ readonly events: CellContext['events'] }>(
    manifest.id,
    'child',
    manifest,
  );
  private readonly boostChain = new BoostChainGrandchildCell();
  private readonly repairPad = new RepairPadGrandchildCell();

  create(): void {
    this.grandchildKernel.register(this.boostChain);
    this.grandchildKernel.register(this.repairPad);
    this.grandchildKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    await this.grandchildKernel.initAll({ events: context.events });
  }

  handlePadsHit(boosts: readonly BoostPadDef[], repairs: readonly RepairPadDef[], snap: RaceSnapshot): void {
    for (const pad of boosts) {
      this.boostChain.onHit(pad, snap);
    }
    for (const rpad of repairs) {
      this.repairPad.onHit(rpad, snap);
    }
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
