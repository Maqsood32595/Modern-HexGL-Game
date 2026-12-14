import { describe, expect, it } from 'vitest';
import { CRAFT_CATALOG } from '../../src/config/gameConfig';
import { TRACK_CATALOG } from '../../src/config/trackLayoutConfig';
import { makeHeadlessKernel } from './memoryTwin';

// Production controls, motion resolution and progression, without DOM, rAF,
// audio, portal adapters, localStorage, file writes or network calls.
describe('PIET | isolated 120 Hz race twins', () => {
  for (const track of TRACK_CATALOG) {
    for (const craft of CRAFT_CATALOG) {
      for (const difficulty of ['normal', 'hard', 'expert'] as const) {
        it(`${track.id} / ${craft.id} / ${difficulty} replays exactly`, async () => {
          const { kernel, shipCell } = makeHeadlessKernel();
          try {
            await kernel.boot();
            const { commands, session, snapshots } = kernel;
            session.updateSaveData(d => { d.credits = craft.unlockCost; });
            commands.dispatch('app.unlockCraft', { craftId: craft.id });
            commands.dispatch('app.selectCraft', { craftId: craft.id });
            commands.dispatch('app.selectTrack', { trackId: track.id });
            commands.dispatch('app.selectDifficulty', { difficulty });
            const snap = snapshots.current;
            expect([snap.craftId, snap.trackId, snap.difficulty]).toEqual([craft.id, track.id, difficulty]);
            let finishes = 0;
            kernel.events.on('race.finished', () => finishes++);
            function race() {
              commands.dispatch('app.startRace', {});
              expect(snap.ship.shield).toBe(craft.shieldCapacity);
              const signature = [];
              let frame = 0;
              while (frame < 18000 && (snap.phase === 'COUNTDOWN' || snap.phase === 'RACING')) {
                // Feedback controller cancels bend slip and aims for the track center.
                const s = snap.ship;
                const slip = Math.max(-9, Math.min(9, snap.track.curvature * s.speed ** 2 * 0.043));
                shipCell.setSimulatedInput((slip - 1.8 * s.lateralOffset) / 16, frame % 700 < 210);
                kernel.stepSimulation();
                if (!Number.isFinite(s.distance + s.speed + s.lateralOffset + s.boost + s.shield) ||
                    Math.abs(s.lateralOffset) > snap.track.halfWidth || s.boost < 0 || s.boost > 100) {
                  throw Error('Invalid motion at tick ' + frame);
                }
                if (++frame % 240 === 0) signature.push([s.distance, s.shield, s.boost, snap.position]);
              }
              expect(snap.phase).toBe('RESULTS');
              expect(snap.lap).toBe(3);
              expect(snap.ship.distance).toBeGreaterThanOrEqual(snap.trackLength * 3);
              return { signature, frame, score: snap.score, time: snap.elapsedTimeSec, credits: snap.creditsEarned };
            }
            const first = race();
            commands.dispatch('app.returnToMenu', {});
            expect(race()).toEqual(first);
            expect(finishes).toBe(2);
          } finally {
            kernel.dispose();
          }
        }, 30000);
      }
    }
  }

  it('survives 1000 interrupted launches without duplicate starts or retained race state', async () => {
    const { kernel } = makeHeadlessKernel();
    await kernel.boot();
    let starts = 0;
    kernel.events.on('race.started', () => starts++);
    try {
      kernel.commands.dispatch('app.startRace', {});
      for (let i = 0; i < 1000; i++) {
        for (let j = 0; j < i % 60; j++) kernel.stepSimulation();
        kernel.commands.dispatch('app.togglePause', { reason: 'USER' });
        kernel.commands.dispatch('app.restartRace', {});
        expect(kernel.snapshots.current.phase).toBe('COUNTDOWN');
        expect(kernel.snapshots.current.elapsedTimeSec).toBe(0);
      }
      expect(starts).toBe(0);
      for (let i = 0; i < 360; i++) kernel.stepSimulation();
      expect(starts).toBe(1);
    } finally {
      kernel.dispose();
    }
  }, 30000);
});
