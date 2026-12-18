import { expect, it } from 'vitest';

import { pilot } from './index';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';
import { trial } from '../../../tests/piet/featureTwin';
it('rotates all six styles with distinct home lanes',()=>{
  const names=new Set();
  for(const {id} of TRACK_CATALOG) {
    const grid=[0,1,2].map(i=>pilot(id,i));
    expect(new Set(grid.map(r=>r.lane)).size).toBe(3);
    grid.forEach(r=>names.add(r.name));
  }
  expect(names.size).toBe(6);
});
it.each([true,false])('switches rival plans without changing launch thrust (%s)',async enabled=>{
  await trial('pilot-styles',enabled,({kernel})=>{
    for(let i=0;i<120;i++) kernel.stepSimulation();
    const s=kernel.snapshots.current;
    expect(!!s.rules.pilot).toBe(enabled);
    expect(s.rivals[0]!.speed).toBeCloseTo(36);
  });
});
