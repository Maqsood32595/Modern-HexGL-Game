import { expect,it } from 'vitest';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { sliceIds } from '../../kernel/SliceSwitches';

const traffic=sliceIds.includes('dodge-traffic');
it.each(['normal','hard','expert'] as const)('banks clean passes once on %s, including after a score loss',async difficulty=>{
  const {kernel}=makeHeadlessKernel();
  try{
    await kernel.boot();
    const {commands,events,session,snapshots}=kernel;
    commands.dispatch('app.selectDifficulty',{difficulty});
    for(const id of ['dodge-traffic','endless-payouts','streak-bonus'])
      commands.dispatch('app.setSlice',{id,enabled:true});
    commands.dispatch('app.startRace',{endless:true});
    for(let i=0;i<370;i++)kernel.stepSimulation();
    const s=snapshots.current;
    if(!traffic){
      events.emit('traffic.dodged',{count:1});
      expect(s.pickupCoins).toBe(0);
      return;
    }
    for(let i=0;i<5;i++)events.emit('pickups.changed',{kind:'speed',padId:'pad-'+i});
    expect(s.pickupCoins).toBe(0);
    // Force three physical passes. The middle ship is hit before leaving view.
    for(const hit of [false,true,false]){
      const r=s.rivals[0]!;
      s.ship.speed=100;
      if(hit){
        s.ship.distance=r.distance-1;
        s.ship.lateralOffset=r.lateralOffset;
        kernel.stepSimulation();
      }
      s.ship.distance=r.distance+7;
      s.ship.lateralOffset=r.lateralOffset>0?-7:7;
      kernel.stepSimulation();
      expect(s.pickupCoins).toBe(s.dodges);
    }
    expect(s.dodges).toBe(2);
    for(let count=3;count<=20;count++)events.emit('traffic.dodged',{count});
    const total=({normal:20,hard:21,expert:22})[difficulty];
    expect(s.pickupCoins).toBe(total);
    expect(session.getSaveData().credits).toBe(total);
    commands.dispatch('app.restartRace',{});
    events.emit('traffic.dodged',{count:1});
    expect(s.pickupCoins).toBe(0);
    expect(session.getSaveData().credits).toBe(total);
  }finally{kernel.dispose();}
});
it.each(['dodge-payouts','coinProgression'] as const)('respects the %s switch',async id=>{
  const {kernel}=makeHeadlessKernel();
  try{
    await kernel.boot();
    kernel.commands.dispatch('app.setSlice',{id:'dodge-traffic',enabled:true});
    kernel.commands.dispatch('app.setSlice',{id,enabled:false});
    kernel.commands.dispatch('app.startRace',{endless:true});
    for(let i=0;i<370;i++)kernel.stepSimulation();
    kernel.events.emit('traffic.dodged',{count:1});
    expect(kernel.session.getSaveData().credits).toBe(0);
  }finally{kernel.dispose();}
});
