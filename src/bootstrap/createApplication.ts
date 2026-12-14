import manifestData from '../../fractal.manifest.json';
import type { PortalAdapter } from '../contracts/eventsAndPortal';
import { AudioSynthCell } from '../cells/audio-synth-cell/index';
import { HudFlowCell } from '../cells/hud-flow-cell/index';
import { PortalSdkCell } from '../cells/portal-sdk-cell/index';
import { RendererVfxCell } from '../cells/renderer-vfx-cell/index';
import { ShipControllerCell } from '../cells/ship-controller-cell/index';
import { TrackPhysicsCell } from '../cells/track-physics-cell/index';
import { FractalKernel, type KernelManifestConfig } from '../kernel/FractalKernel';

export interface ApplicationOptions {
  rootElement: HTMLElement;
  canvasElement: HTMLCanvasElement;
  portalAdapter?: PortalAdapter;
}

export async function createApplication(opts: ApplicationOptions): Promise<FractalKernel> {
  const config: KernelManifestConfig = {
    fixedStepHz: manifestData.kernel.fixedStepHz,
    maxSubSteps: manifestData.kernel.maxSubSteps,
    maxFrameDeltaMs: manifestData.kernel.maxFrameDeltaMs,
    simulation: manifestData.pipelines.simulation,
    presentation: manifestData.pipelines.presentation,
  };

  const kernel = new FractalKernel(config, opts.rootElement, opts.canvasElement);

  const cells = {
    'track-physics-cell': () => new TrackPhysicsCell(),
    'ship-controller-cell': () => new ShipControllerCell(),
    'renderer-vfx-cell': () => new RendererVfxCell(),
    'audio-synth-cell': () => new AudioSynthCell(),
    'hud-flow-cell': () => new HudFlowCell(),
    'portal-sdk-cell': () => new PortalSdkCell(opts.portalAdapter),
  };

  for (const ref of manifestData.cells) {
    if (!ref.enabled) continue;
    const factory = cells[ref.id as keyof typeof cells];
    if (!factory) {
      throw new Error(`No registered cell factory for manifest id "${ref.id}"`);
    }
    kernel.registerCell(factory());
  }

  await kernel.boot();
  return kernel;
}
