import { describe, expect, it } from 'vitest';
import manifestData from '../../fractal.manifest.json';
import { AudioSynthCell } from '../../src/cells/audio-synth-cell/index';
import { HudFlowCell } from '../../src/cells/hud-flow-cell/index';
import { LocalPortalAdapter, PortalSdkCell } from '../../src/cells/portal-sdk-cell/index';
import { RendererVfxCell } from '../../src/cells/renderer-vfx-cell/index';
import { ShipControllerCell } from '../../src/cells/ship-controller-cell/index';
import { TrackPhysicsCell } from '../../src/cells/track-physics-cell/index';
import { FractalKernel } from '../../src/kernel/FractalKernel';
import { sliceIds } from '../../src/kernel/SliceSwitches';

function makeDomMocks() {
  const removed = new Set<string>();
  const mkNode = (selector='') => ({
    remove() { removed.add(selector); },
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {} as Record<string, string>,
    style: {} as Record<string, string>,
    classList: {
      toggle() {},
      add() {},
      remove() {},
      contains() {
        return false;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getAttribute() {
      return '';
    },
    querySelectorAll() {
      return [];
    },
    querySelector(child:string) {
      return mkNode(child);
    },
  });

  return {
    removed,
    rootEl: mkNode() as unknown as HTMLElement,
    canvasEl: mkNode() as unknown as HTMLCanvasElement,
  };
}

describe('Maqsood32595 Child-Grandchild Fractal Hierarchy Verification', () => {
  it('mounts all 6 parents, 21 children, and 10 grandchildren with clean isolation and disposal', async () => {
    const { rootEl, canvasEl, removed } = makeDomMocks();
    const kernel = new FractalKernel(
      {
        fixedStepHz: manifestData.kernel.fixedStepHz,
        maxSubSteps: manifestData.kernel.maxSubSteps,
        maxFrameDeltaMs: manifestData.kernel.maxFrameDeltaMs,
        simulation: manifestData.pipelines.simulation,
        presentation: manifestData.pipelines.presentation,
      },
      rootEl,
      canvasEl,
    );

    const parents = [
      new TrackPhysicsCell(),
      new ShipControllerCell(),
      new RendererVfxCell(),
      new AudioSynthCell(),
      new HudFlowCell(),
      new PortalSdkCell(new LocalPortalAdapter()),
    ];
    for (const p of parents) kernel.registerCell(p);

    await kernel.boot();

    for (const control of ['btn','rank']) {
      expect(removed.has(`[data-testid="${control}-endless"]`)).toBe(false);
      expect(removed.has(`[data-testid="${control}-dodge"]`)).toBe(!sliceIds.includes('dodge-traffic'));
    }

    const tree = parents.map((p) => p.getHierarchy?.());
    let totalChildren = 0;
    let totalGrandchildren = 0;

    for (const node of tree) {
      expect(node).toBeDefined();
      expect(node?.level).toBe('parent');
      for (const c of node?.children ?? []) {
        totalChildren++;
        expect(c.level).toBe('child');
        expect(c.parentCell).toBe(node?.id);
        for (const gc of c.children ?? []) {
          totalGrandchildren++;
          expect(gc.level).toBe('grandchild');
          expect(gc.parentCell).toBe(c.id);
        }
      }
    }

    expect(parents.length).toBe(6);
    expect(totalChildren).toBe(21);
    expect(totalGrandchildren).toBe(10);

    kernel.resetRun('restart');
    expect(kernel.snapshots.current.phase).toBe('MENU');
    kernel.dispose();
  });
});
