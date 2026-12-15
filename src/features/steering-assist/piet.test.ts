import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Steering assist enabled=%s', async enabled => {
  await trial('steering-assist',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.steeringAssist).toBe(enabled);
    snap.ship.lateralOffset = 4;
    snap.ship.speed = 0;
    kernel.stepSimulation();
    expect(snap.ship.lateralVelocity < -.01).toBe(enabled);
  });
});
