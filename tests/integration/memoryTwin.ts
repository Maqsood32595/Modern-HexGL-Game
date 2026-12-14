import manifestData from '../../fractal.manifest.json';
import { ShipControllerCell } from '../../src/cells/ship-controller-cell/index';
import { TrackPhysicsCell } from '../../src/cells/track-physics-cell/index';
import { FractalKernel } from '../../src/kernel/FractalKernel';

export function makeHeadlessKernel() {
  const fakeEl = {
    innerHTML: '',
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const fakeCanvas = { ...fakeEl } as unknown as HTMLCanvasElement;

  const kernel = new FractalKernel(
    {
      ...manifestData.kernel,
      simulation: manifestData.pipelines.simulation,
      presentation: [],
    },
    fakeEl,
    fakeCanvas,
  );
  const trackCell = new TrackPhysicsCell();
  const shipCell = new ShipControllerCell();
  kernel.registerCell(trackCell);
  kernel.registerCell(shipCell);
  return { kernel, trackCell, shipCell };
}