import { describe, expect, it } from 'vitest';
import manifestData from '../../fractal.manifest.json';
import { ShipControllerCell } from '../../src/cells/ship-controller-cell/index';
import { TrackPhysicsCell } from '../../src/cells/track-physics-cell/index';
import { FractalKernel } from '../../src/kernel/FractalKernel';

function makeHeadlessKernel() {
  const fakeEl = {
    innerHTML: '',
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const fakeCanvas = { ...fakeEl } as unknown as HTMLCanvasElement;

  const simStages = manifestData.pipelines.simulation.filter(
    (s) => s.cell === 'track-physics-cell' || s.cell === 'ship-controller-cell',
  );
  const kernel = new FractalKernel(
    {
      fixedStepHz: 120,
      maxSubSteps: 8,
      maxFrameDeltaMs: 100,
      simulation: simStages,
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

describe('FractalKernel headless 120Hz race lifecycle integration', () => {
  it('completes 3 full laps deterministically and triggers race.finished', async () => {
    const { kernel, shipCell } = makeHeadlessKernel();
    await kernel.boot();

    let finishEvents = 0;
    const lapsSeen: number[] = [];
    kernel.events.on('lap.completed', ({ lap }) => lapsSeen.push(lap));
    kernel.events.on('race.finished', () => finishEvents++);

    kernel.commands.dispatch('app.startRace', {});
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    expect(kernel.snapshots.current.phase).toBe('RACING');
    shipCell.setSimulatedInput(0, true); // Boost past the AI pack!

    for (let i = 0; i < 12_000 && finishEvents === 0; i++) {
      kernel.stepSimulation(1 / 120);
      expect(Number.isFinite(kernel.snapshots.current.ship.speed)).toBe(true);
      expect(Number.isFinite(kernel.snapshots.current.ship.distance)).toBe(true);
    }

    expect(kernel.snapshots.current.phase).toBe('RESULTS');
    const credits = kernel.session.getSaveData().credits;
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    expect(kernel.session.getSaveData().credits).toBe(credits);
    expect(finishEvents).toBe(1);
    expect(lapsSeen).toEqual([1, 2, 3]);
    expect(kernel.snapshots.current.position).toBe(1);
    kernel.dispose();
  });

  it('freezes the countdown, resumes on the exact tick and consumes full boost once', async () => {
    const { kernel } = makeHeadlessKernel();
    await kernel.boot();
    const ticks: number[] = [];
    kernel.events.on('countdown.tick', ({ remaining }) => ticks.push(remaining));
    kernel.events.emit('reward.fullBoostGranted', { rewardId: 'start' });
    kernel.commands.dispatch('app.startRace', {});
    for (let i = 0; i < 130; i++) kernel.stepSimulation();
    kernel.commands.dispatch('app.togglePause', { reason: 'USER' });
    for (let i = 0; i < 500; i++) kernel.stepSimulation();
    expect(ticks).toEqual([3, 2]);
    kernel.commands.dispatch('app.togglePause', { reason: 'USER' });
    for (let i = 0; i < 230; i++) kernel.stepSimulation();
    expect(ticks).toEqual([3, 2, 1, 0]);
    expect(kernel.snapshots.current.ship.boost).toBe(100);
    kernel.commands.dispatch('app.restartRace', {});
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    expect(kernel.snapshots.current.ship.boost).toBe(45);
    kernel.dispose();
  });

  it('depletes shield on continuous wall scrape, crashes, and repairs once cleanly', async () => {
    const { kernel, shipCell } = makeHeadlessKernel();
    await kernel.boot();

    let crashes = 0;
    kernel.events.on('race.crashed', () => {
      crashes++;

    });

    kernel.commands.dispatch('app.startRace', {});
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    expect(kernel.snapshots.current.phase).toBe('RACING');
    shipCell.setSimulatedInput(-1, true); // Hard steer into left barrier

    for (let i = 0; i < 2000 && crashes === 0; i++) {
      kernel.stepSimulation(1 / 120);
    }
    expect(kernel.snapshots.current.phase).toBe('CRASHED');
    expect(crashes).toBe(1);
    expect(kernel.snapshots.current.ship.shield).toBe(0);

    // Confirm single-use repair restores centered safe state
    kernel.events.emit('reward.repairGranted', { amount: 65, rewardId: 'tok_1' });
    expect(kernel.snapshots.current.phase).toBe('RACING');
    expect(kernel.snapshots.current.ship.shield).toBe(65);
    expect(kernel.snapshots.current.ship.lateralOffset).toBe(0);

    kernel.dispose();
  });
});
