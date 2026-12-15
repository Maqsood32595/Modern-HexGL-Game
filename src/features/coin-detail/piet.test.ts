import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as T from 'three';
import { coinLoader, dressCoins } from './index';
it.each([true,false])('Minted coins enabled=%s', async enabled => {
  await trial('coin-detail',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.pickupCoins).toBe(0);
    expect(kernel.session.getSaveData().credits).toBe(0);
  });
});

const bytes=readFileSync(resolve('src/features/coin-detail/coin.glb'));
const decode=()=>coinLoader().parseAsync(new Uint8Array(bytes).buffer,'');

it('decodes one compressed coin in RAM and restores the same instanced batch',async ()=>{
  expect(bytes.length).toBeLessThan(25000);
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),9);
  const {geometry,material,instanceMatrix}=batch;
  const restore=await dressCoins(batch,decode,()=>true);
  expect(batch.geometry.index!.count/3).toBeLessThan(2500);
  expect(batch.geometry.hasAttribute('color')).toBe(true);
  expect(batch.geometry.hasAttribute('normal')).toBe(true);
  expect(batch.material).toBeInstanceOf(T.MeshStandardMaterial);
  batch.geometry.computeBoundingBox();
  const size=batch.geometry.boundingBox!.getSize(new T.Vector3());
  expect(size.x).toBeCloseTo(2,1);
  expect(size.z).toBeGreaterThan(.45);
  expect(batch.instanceMatrix).toBe(instanceMatrix);
  restore!();
  expect(batch.geometry).toBe(geometry);
  expect(batch.material).toBe(material);
  batch.dispose();geometry.dispose();material.dispose();
});

it('discards a late GLB when the setup changes during decoding',async ()=>{
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),9);
  const model=await decode();
  const mesh=model.scene.children[0] as T.Mesh;
  let disposed=false;
  mesh.geometry.addEventListener('dispose',()=>{disposed=true;});
  expect(await dressCoins(batch,async()=>model,()=>false)).toBeUndefined();
  expect(disposed).toBe(true);
  expect(batch.geometry).toBeInstanceOf(T.BoxGeometry);
  batch.dispose();batch.geometry.dispose();batch.material.dispose();
});
