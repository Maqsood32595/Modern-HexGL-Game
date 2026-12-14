import * as THREE from 'three';
import type { TrackConfigEntry } from '../../../../config/trackLayoutConfig';
import type { CellHierarchyNode, SubCell } from '../../../../contracts/kernel';
import type { TrackSample } from '../../../../contracts/simulation';
import { ChildKernel } from '../../../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { GrandMountainsCell } from './children/grand-mountains-cell';
import { GrandSunCell } from './children/grand-sun-cell';

export class HorizonEnvironmentChildCell implements SubCell {
  readonly manifest = manifest;
  private readonly grandchildKernel = new ChildKernel<never>(manifest.id, 'child', manifest);
  private readonly sunCell = new GrandSunCell();
  private readonly mountainsCell = new GrandMountainsCell();

  create(): void {
    this.grandchildKernel.register(this.sunCell);
    this.grandchildKernel.register(this.mountainsCell);
    this.grandchildKernel.createAll();
  }

  build(
    trackCfg: TrackConfigEntry,
    samples: readonly TrackSample[],
    sampler: (distance: number, out?: TrackSample) => TrackSample,
    trackLength: number,
    buildingBudget: number,
  ): { group: THREE.Group; setTime: (t: number) => void; dispose: () => void } {
    const group = new THREE.Group();
    const sunRes = this.sunCell.build(trackCfg);
    const mtnRes = this.mountainsCell.build(trackCfg, samples, sampler, trackLength, buildingBudget);
    group.add(sunRes.group, mtnRes.group);
    return {
      group,
      setTime: (t: number) => {
        sunRes.setTime(t);
        mtnRes.setTime(t);
      },
      dispose: () => {
        sunRes.dispose();
        mtnRes.dispose();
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
