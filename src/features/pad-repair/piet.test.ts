import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Health pad repair enabled=%s', async enabled => {
  await trial('pad-repair',enabled,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.padRepair).toBe(enabled);
    const pad=trackCell.getRepairPads()[0]!;
    snap.ship.distance=pad.distance-.3;
    snap.ship.lateralOffset=pad.lateralOffset;
    snap.ship.speed=80;
    snap.ship.shield=50;
    kernel.stepSimulation();
    expect(snap.ship.shield > 50).toBe(enabled);
    expect(snap.pickups.health).toBe(1);
  });
});
