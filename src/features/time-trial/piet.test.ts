import { expect, it } from 'vitest';

import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { playback } from './index';
it('races solo with a bounded non-colliding replay and separate records',async()=>{
  const {kernel:k}=makeHeadlessKernel();
  try{
    await k.boot();
    const s=k.snapshots.current;
    k.commands.dispatch('app.startRace',{solo:true});
    expect(s.rivals).toHaveLength(0);
    for(let i=0;i<9000&&s.phase!=='RESULTS';i++) k.stepSimulation();
    const trace=k.session.getSaveData().ghosts!['cityscape-reborn/normal']!;
    expect(trace.length).toBe(130);
    expect(playback(trace,trace[64]!,s.trackLength)?.distance).toBeCloseTo(.5*s.trackLength);
    expect(k.session.getSaveData().bestRaceSec).toBeNull();
    k.commands.dispatch('app.returnToMenu',{});
    k.commands.dispatch('app.startRace',{});
    expect(s.rivals.length).toBe(3);
  }finally{k.dispose();}
});
