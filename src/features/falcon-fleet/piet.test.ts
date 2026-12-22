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
import { createHash } from 'node:crypto';
it('keeps the supplied WebGL racer and both of its original texture maps in the starter slot',()=>{
  const id=fleet({expandedFleet:true})[0]!;
  expect(id.name).toBe('FEISAR');
  const b=readFileSync('public/'+id.glbUrl);
  expect(createHash('sha256').update(b).digest('hex')).toBe('04d269eab378110eb3888adcd7be5c6c705572903ac7238e5d13fd4ffc0205e4');
  const json=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  expect(json.images.length).toBe(2);
  expect(json.materials[0].normalTexture.index).toBe(1);
});
it('ships indexed GLBs below 140 kB per new hull',()=>{
  for(const id of ['talon','dart','ray','halo_gt']){
    const b=readFileSync('public/assets/ships/'+id+'.glb');
    expect(b.length).toBeLessThan(140000);
    expect(b.readUInt32LE(8)).toBe(b.length);
    const model=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
    expect(model.meshes[0].primitives).toHaveLength(5);
    expect(model.images).toHaveLength(1);
    const atlas=model.images[model.textures[0].extensions.EXT_texture_webp.source];
    const offset=28+b.readUInt32LE(12)+model.bufferViews[atlas.bufferView].byteOffset;
    expect(atlas.mimeType).toBe('image/webp');
    expect(b.subarray(offset+8,offset+12).toString()).toBe('WEBP');
    const painted=model.meshes[0].primitives[0];
    expect(model.accessors[painted.attributes.TEXCOORD_0].count).toBe(model.accessors[painted.attributes.POSITION].count);
    expect(model.materials[painted.material].pbrMetallicRoughness.baseColorTexture.index).toBe(0);
    for(const part of model.meshes[0].primitives) expect(model.accessors[part.indices].componentType).toBe(5123);
  }
});
