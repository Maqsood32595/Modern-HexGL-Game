import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Speed pad boost enabled=%s', async enabled => {
  await trial('pad-boost',enabled,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.padBoost).toBe(enabled);
    const pad=trackCell.getBoostPads()[0]!;
    snap.ship.distance=pad.distance-.3;
    snap.ship.lateralOffset=pad.lateralOffset;
    snap.ship.speed=110;
    kernel.stepSimulation();
    expect(snap.ship.speed > 120).toBe(enabled);
    expect(snap.pickups.speed).toBe(1);
  });
});
