import {expect,it,vi} from 'vitest';
import type { DifficultyTier } from '../../src/contracts/simulation';
import {sliceIds} from '../../src/kernel/SliceSwitches';
import {circuitPads} from '../../src/shared/pickups';
import {makeHeadlessKernel} from '../integration/memoryTwin';

type Mode='Circuit'|'Collection'|'Dodge';

// Drive the starter ship with actual controls. Use a repeatable traffic seed,
// play an opening three-lap race or a complete rotation of the eight tracks.
async function drive(difficulty:DifficultyTier,mode:Mode,visible:boolean){
  const {kernel,shipCell}=makeHeadlessKernel();
  let seed=2609;
  const random=vi.spyOn(Math,'random').mockImplementation(()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  });
  try {
    await kernel.boot();
    const {commands,session,snapshots}=kernel;
    commands.dispatch('app.selectDifficulty',{difficulty});
    commands.dispatch('app.setSlice',{id:'dodge-traffic',enabled:mode==='Dodge'});
    for(const id of ['gold-tokens','coin-detail','pickup-feedback']){
      if(sliceIds.includes(id))commands.dispatch('app.setSlice',{id,enabled:visible});
    }
    const s=snapshots.current;
    commands.dispatch('app.startRace',{endless:mode!=='Circuit'});
    for(let tick=0;tick<30000 && s.phase!=='RESULTS' && s.phase!=='CRASHED' && s.lap<=8;tick++){
      const ship=s.ship;
      const slip=Math.max(-9,Math.min(9,s.track.curvature*ship.speed**2*.043));
      const distance=ship.distance%s.trackLength;
      const pad=circuitPads(s.trackId).find(p=>p.fraction*s.trackLength>=distance);
      const target=mode==='Dodge' ? ((s.rivals[0]?.lateralOffset??0)>0?-5:5)
        : pad&&pad.fraction*s.trackLength-distance<110 ? pad.offset : 0;
      shipCell.setSimulatedInput((slip+3.7*(target-ship.lateralOffset))/16,s.lap===1&&ship.distance<300);
      kernel.stepSimulation();
    }
    if(mode==='Circuit')expect(s.phase).toBe('RESULTS');
    else expect(s.lap).toBe(9);
    const credits=session.getSaveData().credits;
    return {credits,seconds:s.elapsedTimeSec,perMinute:credits*60/s.elapsedTimeSec};
  }finally{
    kernel.dispose();
    random.mockRestore();
  }
}

// A cross-feature benchmark only applies when the stock racing rules are present.
// Individual payout tests also run on builds with features physically removed.
if(['earned-coins','endless-payouts','dodge-payouts','dodge-traffic','frontier-circuits',
  'competitive-rivals','ship-contact','race-damage','pad-boost','precision-drive',
  'pilot-styles','slipstream'].every(id=>sliceIds.includes(id))){
  it('keeps each mode near Circuit earnings and makes difficulty increases gradual',async()=>{
    let previous=[0,0,0];
    for(const difficulty of ['normal','hard','expert'] as const){
      const rates:number[]=[];
      for(const mode of ['Circuit','Collection','Dodge'] as const){
        const result=await drive(difficulty,mode,false);
        expect(await drive(difficulty,mode,true)).toEqual(result);
        rates.push(result.perMinute);
      }
      console.log('Starter ship coins/min, Circuit, Collection, Dodge',difficulty,rates.map(x=>x.toFixed(1)));
      for(const [i,rate] of rates.entries()){
        expect(rate/rates[0]!).toBeGreaterThan(.90);
        expect(rate/rates[0]!).toBeLessThan(1.10);
        expect(rate).toBeGreaterThan(previous[i]!);
        if(previous[i])expect(rate/previous[i]!).toBeLessThan(1.25);
      }
      previous=rates;
    }
  },60000);
}else{
  it('keeps the game bootable with optional reward or driving features removed',async()=>{
    const {kernel}=makeHeadlessKernel();
    try{await kernel.boot(); expect(kernel.session.getSaveData().credits).toBe(0);}
    finally{kernel.dispose();}
  });
}
