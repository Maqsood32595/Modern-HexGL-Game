import { expect, it } from 'vitest';

import { unlock } from './index';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { createDefaultSaveData } from '../../kernel/SessionStore';
it('gates all forty rounds on the preceding finish',()=>{
  const d=createDefaultSaveData();d.stars=[];
  for(let i=0;i<40;i++){
    expect(unlock(i,d,{frontier:true})).toBeDefined();
    expect(unlock(i+1,d,{frontier:true})).toBeUndefined();
    d.stars.push(1);
  }
  expect(unlock(40,d,{frontier:true})).toBeUndefined();
});
it('rejects locked events and keeps quick race records separate',async()=>{
  const {kernel:k}=makeHeadlessKernel();
  try{
    await k.boot();
    const s=k.snapshots.current;
    k.commands.dispatch('app.startRace',{career:1});
    expect(s.phase).toBe('MENU');
    k.commands.dispatch('app.startRace',{career:0});
    expect(s.totalLaps).toBe(1);
    for(let j=0;j<9000 && s.phase!=='RESULTS';j++) k.stepSimulation();
    expect(s.phase).toBe('RESULTS');
    expect(k.session.getSaveData().stars?.[0]).toBeGreaterThan(0);
    expect(k.session.getSaveData().bestRaceSec).toBeNull();
    k.commands.dispatch('app.returnToMenu',{});
    k.commands.dispatch('app.startRace',{});
    expect(s.totalLaps).toBe(3);
    expect(s.career).toBeUndefined();
  }finally{k.dispose();}
});
