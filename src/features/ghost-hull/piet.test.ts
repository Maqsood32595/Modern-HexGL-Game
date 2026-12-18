import { expect, it } from 'vitest';

import { Group,Mesh,BoxGeometry,MeshBasicMaterial } from 'three';
import { copyHull } from './index';
it('shares vertex buffers without recolouring the real racer',()=>{
  const source=new Group(),original=new Mesh(new BoxGeometry(),new MeshBasicMaterial());
  source.add(original);
  const tint=new MeshBasicMaterial({transparent:true,opacity:.32});
  const replay=copyHull(source,tint).children[0] as Mesh;
  expect(replay.geometry).toBe(original.geometry);
  expect(replay.material).toBe(tint);
  expect(original.material).not.toBe(tint);
  original.geometry.dispose();original.material.dispose();tint.dispose();
});
