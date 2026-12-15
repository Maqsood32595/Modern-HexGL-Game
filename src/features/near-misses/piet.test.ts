import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Near misses enabled=%s', async enabled => {
  await trial('near-misses',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.nearMiss).toBe(enabled);
    snap.ship.speed=90;
    snap.ship.lateralOffset=snap.track.halfWidth-1.7;
    kernel.stepSimulation();
    expect(snap.nearMissCount > 0).toBe(enabled);
  });
});
