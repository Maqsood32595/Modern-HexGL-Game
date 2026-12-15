import { describe, expect, it } from 'vitest';
import { makeHeadlessKernel } from './memoryTwin';

describe('FractalKernel headless 120Hz race lifecycle integration', () => {
  it('completes 3 full laps deterministically and triggers race.finished', async () => {
    const { kernel, shipCell } = makeHeadlessKernel();
    await kernel.boot();

    kernel.commands.dispatch('app.setSlice', {id:'earned-coins',enabled:false});
    // Exercise the original pacing and assisted passing envelope independently.
    kernel.commands.dispatch('app.setSlice', {id:'competitive-rivals',enabled:false});
    kernel.commands.dispatch('app.setSlice', {id:'ship-contact', enabled:false});
    let finishEvents = 0;
    const lapsSeen: number[] = [];
    kernel.events.on('lap.completed', ({ lap }) => lapsSeen.push(lap));
    kernel.events.on('race.finished', () => finishEvents++);

    kernel.commands.dispatch('app.startRace', {});
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    expect(kernel.snapshots.current.phase).toBe('RACING');
    expect(kernel.snapshots.current.rivals.every(r => r.craftId === 'hex-mk1f')).toBe(true);
    // Pilot steers against the signed curvature, saving boost for straights.

    for (let i = 0; i < 12_000 && finishEvents === 0; i++) {
      const turn = kernel.snapshots.current.track.curvature;
      shipCell.setSimulatedInput(turn * 35, Math.abs(turn) < 0.009);
      kernel.stepSimulation(1 / 120);
      const { ship, rivals } = kernel.snapshots.current;
      for (const rival of rivals) {
        if (Math.abs(rival.distance - ship.distance) < 5) {
          expect(Math.abs(rival.lateralOffset - ship.lateralOffset)).toBeGreaterThan(4.6);
        }
      }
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
    expect(credits).toBeGreaterThanOrEqual(300);
    kernel.commands.dispatch('app.returnToMenu', {});
    kernel.commands.dispatch('app.unlockCraft', { craftId: 'phantom-x1' });
    kernel.commands.dispatch('app.selectCraft', { craftId: 'phantom-x1' });
    expect(kernel.session.getSaveData().credits).toBe(credits - 250);
    kernel.commands.dispatch('app.startRace', {});
    const snap = kernel.snapshots.current;
    expect(snap.craftId).toBe('phantom-x1');
    expect(new Set([snap.craftId, ...snap.rivals.map(r => r.craftId)]).size).toBe(4);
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

  it('recharges in a slipstream and converts braking into a steered drift', async () => {
    const { kernel } = makeHeadlessKernel();
    await kernel.boot();
    kernel.commands.dispatch('app.startRace', {});
    for (let i = 0; i < 360; i++) kernel.stepSimulation();
    const { ship, rivals } = kernel.snapshots.current;
    ship.speed = 95;
    // Match speed to stay in the wake during the drift instead of
    // running into a stationary ship halfway through the measurement.
    rivals[0]!.speed = ship.speed;
    rivals[0]!.lateralOffset = 0;
    kernel.stepSimulation();
    expect(ship.drafting).toBe(true);
    const before = ship.boost;
    kernel.commands.dispatch('app.touchInput', { left: true, right: false, brake: true, boost: false });
    for (let i = 0; i < 30; i++) kernel.stepSimulation();
    expect(ship.drifting).toBe(true);
    expect(ship.lateralOffset).toBeLessThan(-1);
    expect(ship.boost - before).toBeGreaterThan(5);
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
