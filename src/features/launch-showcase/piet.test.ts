import { expect, it } from 'vitest';

import { turbine } from './index';
import { CRAFT_CATALOG } from '../../config/gameConfig';
import { trial } from '../../../tests/piet/featureTwin';
import { Group } from 'three';
it('removes all turbine assemblies on ship selection',()=>{
  const parent=new Group();
  for(const spec of CRAFT_CATALOG){
    const t=turbine(spec.id);
    parent.add(t.casing);
    expect(t.rotors.length).toBeGreaterThanOrEqual(1);
    for(const r of t.rotors) expect(r.position.z).toBeLessThan(-2.5);
    t.dispose();
    expect(parent.children).toHaveLength(0);
  }
});
it.each([true,false])('launch view enabled %s',async enabled=>{
  await trial('launch-showcase',enabled,({kernel})=>expect(kernel.snapshots.current.rules.showcase).toBe(enabled));
});
