import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { totals } from './index';

it.each([true,false])('Circuit pickup totals enabled=%s', async enabled => {
  await trial('circuit-totals',enabled,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    expect(snap.endless).toBe(false);
    const [first,second] = trackCell.getBoostPads();
    snap.ship.distance = first!.distance - .25;
    snap.ship.speed = 100;
    kernel.stepSimulation();
    snap.ship.distance = second!.distance + second!.halfLength - .15;
    kernel.stepSimulation();
    expect(totals(snap,'speed')).toEqual({perLap:10,race:'1/30',missed:1});
    expect(totals(snap,'health')).toEqual({perLap:2,race:'0/6',missed:0});
  });
});
