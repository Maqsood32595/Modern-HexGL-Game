import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { circuitPads } from '../../shared/pickups';

it.each([true,false])('Flying coins enabled=%s', async enabled => {
  await trial('gold-tokens',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    const pads = circuitPads(snap.trackId);
    const mid = (pads[0]!.fraction + pads[1]!.fraction)*snap.trackLength/2;
    snap.ship.distance = mid-20;
    snap.ship.speed = 100;
    for (let i=0;i<60;i++) kernel.stepSimulation();
    expect(snap.pickupCoins).toBe(enabled ? 3 : 0);
    expect(kernel.session.getSaveData().credits).toBe(snap.pickupCoins);
  });
});
