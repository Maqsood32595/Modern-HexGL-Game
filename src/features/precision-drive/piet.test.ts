import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
it.each([true,false])('earns a free burst, then loses it on contact (%s)',async enabled=>{
  await trial('precision-drive',enabled,({kernel})=>{
    const s=kernel.snapshots.current;
    const charge=()=>kernel.events.emit('track.boostPad',{padId:'A',speedBoost:1,reserveGain:0,chain:1});
    for(let i=0;i<4;i++) charge();
    expect(s.rules.overdrive).toBe(enabled?2:0);
    kernel.events.emit('ship.contact',{offset:0,distance:0,side:1,impulse:2});
    charge();
    expect(s.rules.overdrive).toBe(0);
    expect(s.dodgeScore).toBe(0);
  });
});
it('expires after two active seconds',async()=>{
  await trial('precision-drive',true,({kernel})=>{
    for(let i=0;i<7;i++) kernel.events.emit('traffic.dodged',{count:i+1});
    expect(kernel.snapshots.current.rules.overdrive).toBe(2);
    for(let i=0;i<242;i++) kernel.stepSimulation();
    expect(kernel.snapshots.current.rules.overdrive).toBe(0);
  },true);
});
