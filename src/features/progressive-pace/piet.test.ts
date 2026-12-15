import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Rising speed enabled=%s', async enabled => {
  await trial('progressive-pace',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    for (const completed of [1,3,6,10,200]) {
      kernel.events.emit('endless.advanced',{trackId:snap.trackId,completed});
      expect(snap.rules.pace).toBeCloseTo(enabled ? 1+Math.min(6,completed)*.03 : 1);
    }
    kernel.commands.dispatch('app.restartRace',{});
    expect(snap.rules.pace).toBe(1);
  },true);
});
