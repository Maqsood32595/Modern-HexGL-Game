import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../config/trackLayoutConfig';
import type { CellHierarchyNode, SubCell } from '../../../../contracts/kernel';
import type { TrackSample } from '../../../../contracts/simulation';
import { ChildKernel } from '../../../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { GrandGantryGateCell } from './children/grand-gantry-gate-cell';
import { GrandGlowRailsCell } from './children/grand-glow-rails-cell';
import { GrandPadTexturesCell } from './children/grand-pad-textures-cell';

export class TrackPropsChildCell implements SubCell {
  readonly manifest = manifest;
  private readonly grandchildKernel = new ChildKernel<never>(manifest.id, 'child', manifest);
  private readonly gantryCell = new GrandGantryGateCell();
  private readonly railsCell = new GrandGlowRailsCell();
  private readonly padsCell = new GrandPadTexturesCell();

  create(): void {
    this.grandchildKernel.register(this.gantryCell);
    this.grandchildKernel.register(this.railsCell);
    this.grandchildKernel.register(this.padsCell);
    this.grandchildKernel.createAll();
  }

  build(
    trackCfg: TrackConfigEntry,
    samples: readonly TrackSample[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    trackLength: number,
  ): { group: THREE.Group; setTime: (t: number) => void; dispose: () => void } {
    const group = new THREE.Group();
    const gRes = this.gantryCell.build(trackCfg, sampler, trackLength);
    const rRes = this.railsCell.build(trackCfg, samples);
    const pRes = this.padsCell.build(trackCfg, samples, sampler, trackLength);
    group.add(gRes.group, rRes.group, pRes.group);
    return {
      group,
      setTime: (t: number) => {
        rRes.setTime(t);
        pRes.setTime(t);
      },
      dispose: () => {
        gRes.dispose();
        rRes.dispose();
        pRes.dispose();
      },
    };
  }

  dispose(): void {
    this.grandchildKernel.disposeAll();
  }

  getSubTree(): CellHierarchyNode {
    return this.grandchildKernel.buildHierarchyNode();
  }
}
