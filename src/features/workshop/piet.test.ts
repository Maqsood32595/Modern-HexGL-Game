import { expect, it } from 'vitest';

import { install } from './index';
import { createDefaultSaveData } from '../../kernel/SessionStore';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
it('refuses locked ships, stale prices, overdrafts and purchases beyond level 3',()=>{
  const d=createDefaultSaveData();
  d.credits=0;
  expect(install(d,'hex-mk1f',0,55)).toBe(false);
  d.credits=505;
  expect(install(d,'ray',0,55)).toBe(false);
  for(const cost of [55,140,310]){
    expect(install(d,'hex-mk1f',0,cost)).toBe(true);
    expect(install(d,'hex-mk1f',0,cost)).toBe(false);
  }
  expect(d.credits).toBe(0);
  expect(d.parts?.['hex-mk1f']?.[0]).toBe(3);
});
it('switching off the workshop restores factory tuning without losing purchases',async()=>{
  const {kernel:k}=makeHeadlessKernel();
  try{
    await k.boot();
    k.session.updateSaveData(d=>{d.credits=55;install(d,'hex-mk1f',0,55);});
    const speeds:number[]=[];
    for(const enabled of [true,false]){
      k.commands.dispatch('app.setSlice',{id:'workshop',enabled});
      k.commands.dispatch('app.startRace',{});
      for(let j=0;j<480;j++)k.stepSimulation();
      speeds.push(k.snapshots.current.ship.speed);
      k.commands.dispatch('app.returnToMenu',{});
    }
    expect(speeds[0]).toBeCloseTo(speeds[1]!*1.04);
    expect(k.session.getSaveData().parts?.['hex-mk1f']?.[0]).toBe(1);
  }finally{k.dispose();}
});
