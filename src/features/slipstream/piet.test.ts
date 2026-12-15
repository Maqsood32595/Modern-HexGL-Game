import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Slipstream enabled=%s', async enabled => {
  await trial('slipstream',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.drafting).toBe(enabled);
    snap.ship.speed=80;
    snap.rivals[0]!.distance=20;
    snap.rivals[0]!.lateralOffset=0;
    kernel.stepSimulation();
    expect(snap.ship.drafting).toBe(enabled);
  });
});
