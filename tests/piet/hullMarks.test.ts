import { expect, it } from 'vitest';
import { deckGeometry } from '../../src/cells/renderer-vfx-cell/resources/DeckMark';
import { Vector3 } from 'three';

it.each(['feisar','hex-mk1f','phantom-x1','vortex-s2'] as const)('seats the %s mark on the aft deck facing the pilot camera',id=>{
  const geometry=deckGeometry(id)!;
  try{
    const pos=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
    geometry.computeBoundingBox();
    const box=geometry.boundingBox!;
    expect(box.max.x).toBeCloseTo(-box.min.x);
    expect(box.max.z).toBeLessThan(-1);
    expect(box.min.z).toBeGreaterThan(-2);
    const ix=geometry.index!;
    for(let i=0;i<ix.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(pos,ix.getX(i+j)));
      const normal=v[1]!.sub(v[0]!).cross(v[2]!.sub(v[0]!));
      expect(normal.length()).toBeGreaterThan(.00001);
      if(i<18){
        expect(normal.y).toBeGreaterThan(0);
        expect(normal.z).toBeLessThan(0);
      }
    }
    expect(uv.getX(0)).toBeLessThan(uv.getX(1));
    expect(pos.getX(0)).toBeGreaterThan(pos.getX(1));
    expect(pos.getZ(4)).toBeGreaterThan(pos.getZ(0));
    expect(uv.getY(4)).toBeGreaterThan(uv.getY(0));
  }finally{geometry.dispose();}
});
it('needs no insert for the four ships with large visible paint panels',()=>{
  for(const id of ['halo-gt','talon','dart','ray'] as const)expect(deckGeometry(id)).toBeUndefined();
});
