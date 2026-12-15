import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Passive boost recharge enabled=%s', async enabled => {
  await trial('passive-boost',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.boostRegen).toBe(enabled);
    snap.ship.boost=10;
    kernel.stepSimulation();
    expect(snap.ship.boost > 10).toBe(enabled);
  });
});
