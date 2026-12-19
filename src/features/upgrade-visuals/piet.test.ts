import { expect, it, vi } from 'vitest';
import { Group } from 'three';
import { CRAFT_CATALOG } from '../../config/gameConfig';
import { FittedParts } from '../../shared/FittedParts';
import { trial } from '../../../tests/piet/featureTwin';
import { buildParts } from './parts';

it.each([false,true])('Visible upgrades enabled=%s',async enabled=>{
  await trial('upgrade-visuals',enabled,({kernel})=>{
    expect(!!kernel.snapshots.current.rules.fittings).toBe(enabled);
  });
});

it.each(CRAFT_CATALOG)('fits every part on $id at all three levels',({id})=>{
  expect(buildParts(id,[])).toBeUndefined();
  for(let slot=0;slot<8;slot++){
    const levels=Array<number>(8).fill(0);
    for(let n=1;n<=3;n++){
      const preview=buildParts(id,levels,slot)!;
      expect(levels[slot]).toBe(n-1);
      levels[slot]=n;
      const installed=buildParts(id,levels)!;
      const xyz=installed.geometry.getAttribute('position').array;
      expect(xyz.length>0 && xyz.every(Number.isFinite)).toBe(true);
      expect(preview.geometry.getAttribute('position').array).toEqual(xyz);
      for(const mesh of [preview,installed]){
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  }
  const full=buildParts(id,Array(8).fill(3))!;
  expect(full.geometry.getAttribute('position').count/3).toBeLessThan(2700);
  expect(full.geometry.groups).toHaveLength(0);
  full.geometry.dispose();
  full.material.dispose();
});

it('keeps the preview off the racing hull, reuses unchanged parts and releases replaced meshes',()=>{
  const garage=new Group(),race=new Group(),levels=[0,0,0];
  const preview=new FittedParts(),actual=new FittedParts();
  preview.sync(garage,'hex-mk1f',buildParts,levels,2);
  actual.sync(race,'hex-mk1f',buildParts,levels);
  expect(garage.children).toHaveLength(1);
  expect(race.children).toHaveLength(0);
  const old=garage.children[0] as NonNullable<ReturnType<typeof buildParts>>;
  const dispose=vi.spyOn(old.geometry,'dispose');
  levels[2]=1;
  preview.sync(garage,'hex-mk1f',buildParts,levels);
  actual.sync(race,'hex-mk1f',buildParts,levels);
  expect(dispose).toHaveBeenCalledOnce();
  const fitted=race.children[0]!;
  expect(fitted).not.toBe(garage.children[0]);
  for(let frame=0;frame<120;frame++)actual.sync(race,'hex-mk1f',buildParts,levels);
  expect(race.children[0]).toBe(fitted);
  actual.sync(race,'feisar',buildParts,[]);
  expect(race.children).toHaveLength(0);
  preview.sync(garage,'hex-mk1f',undefined,levels);
  expect(garage.children).toHaveLength(0);
  preview.release();actual.release();
});
