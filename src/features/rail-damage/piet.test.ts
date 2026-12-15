import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Wall damage enabled=%s', async enabled => {
  await trial('rail-damage',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.wallDamage).toBe(enabled);
    snap.ship.speed=105;
    snap.ship.lateralOffset=50;
    const shield=snap.ship.shield;
    kernel.stepSimulation();
    expect(snap.ship.shield < shield).toBe(enabled);
    expect(snap.wallContact).toBe(true);
  });
});
