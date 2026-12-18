import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
import { fleet } from '../../config/gameConfig';
it.each([true,false])('offers the right number of distinct hulls (%s)',async enabled=>{
  await trial('falcon-fleet',enabled,({kernel})=>{
    const ships=fleet(kernel.snapshots.current.rules);
    expect(new Set(ships.map(c=>c.glbUrl)).size).toBe(enabled?8:5);
    for(const [i,s] of ships.entries())if(i){
      expect(s.speedMult).toBeGreaterThan(ships[i-1]!.speedMult);
      expect(s.unlockCost).toBeGreaterThan(ships[i-1]!.unlockCost);
    }
  });
});

import { readFileSync } from 'node:fs';
it('ships indexed GLBs below 140 kB per new hull',()=>{
  for(const id of ['feisar','talon','dart','ray','halo_gt']){
    const b=readFileSync('public/assets/ships/'+id+'.glb');
    expect(b.length).toBeLessThan(140000);
    expect(b.readUInt32LE(8)).toBe(b.length);
    const model=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
    expect(model.meshes[0].primitives).toHaveLength(5);
    for(const part of model.meshes[0].primitives) expect(model.accessors[part.indices].componentType).toBe(5123);
  }
});
