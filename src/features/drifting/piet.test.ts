import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Drift enabled=%s', async enabled => {
  await trial('drifting',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.drift).toBe(enabled);
    snap.ship.speed=80;
    kernel.commands.dispatch('app.touchInput',{left:true,right:false,brake:true,boost:false});
    kernel.stepSimulation();
    expect(snap.ship.drifting).toBe(enabled);
  });
});
