import { expect, it } from 'vitest';

import { counts,bucket } from './index';
import { trial } from '../../../tests/piet/featureTwin';
it('restores only known nonnegative integer play counts',()=>{
  const c=counts({Career:2,Collection:-1,Dodge:1.5,name:'pilot'});
  expect(c.Career).toBe(2);expect(c.Collection).toBe(0);expect(c.Dodge).toBe(0);
  expect(c.name).toBeUndefined();
});
it('separates runs by mode',async()=>{
  await trial('launch-feedback',true,({kernel})=>{
    const s=kernel.snapshots.current;
    expect(bucket(s)).toBe('Quick race');
    expect(bucket({...s,career:0})).toBe('Career');
    expect(bucket({...s,solo:true})).toBe('Time trial');
    expect(bucket({...s,endless:true,rules:{...s.rules,dodgeMode:true}})).toBe('Dodge');
  });
});
