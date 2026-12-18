import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { damageLoss } from './index';

const hit={distance:0,offset:0,impulse:10,side:1 as const};
it.each([true,false])('charges shield once per car impact and respects the switch (%s)',async enabled=>{
  await trial('race-damage',enabled,({kernel})=>{
    const s=kernel.snapshots.current;
    let n=0;
    kernel.events.on('shield.changed',()=>n++);
    kernel.events.emit('ship.contact',hit);
    expect(s.ship.shield).toBe(enabled?98:100);
    expect(n).toBe(enabled?1:0);
    s.ship.shield=1;
    kernel.events.emit('ship.contact',hit);
    expect(s.phase).toBe(enabled?'CRASHED':'RACING');
    kernel.commands.dispatch('app.restartRace',{});
    expect(s.ship.shield).toBe(100);
  });
});
it('scales by difficulty and remaining shield fraction, including upgraded hulls',async()=>{
  await trial('race-damage',true,({kernel})=>{
    const s=kernel.snapshots.current;
    s.ship.shield=50;
    for(const [difficulty,loss] of [['normal',.07],['hard',.11],['expert',.15]] as const){
      s.difficulty=difficulty;
      expect(damageLoss(s,100)).toBeCloseTo(loss);
      expect(damageLoss({...s,ship:{...s.ship,shield:80}},160)).toBeCloseTo(loss);
      expect(damageLoss({...s,ship:{...s.ship,shield:100}},100)).toBe(0);
    }
  });
});
it('does not double-charge Dodge traffic or slow a zero-shield endless run',async()=>{
  await trial('race-damage',true,({kernel})=>{
    const s=kernel.snapshots.current;
    for(const dodgeMode of [false,true]){
      s.rules.dodgeMode=dodgeMode;s.ship.shield=0;s.dodgeScore=5;
      kernel.events.emit('ship.contact',hit);
      expect(s.phase).toBe('RACING');
      expect(s.dodgeScore).toBe(5);
      expect(damageLoss(s,100)).toBe(0);
    }
  },true);
});
it('loses distance and boost acceleration under identical input and restores power after repairs',async()=>{
  const results:number[][]=[];
  for(const shield of [100,50,10]){
    const {kernel:k,shipCell}=makeHeadlessKernel();
    try{
      await k.boot();
      for(const id of ['ship-contact','pad-boost','pad-repair','slipstream','precision-drive'])
        k.commands.dispatch('app.setSlice',{id,enabled:false});
      k.commands.dispatch('app.startRace',{});
      for(let i=0;i<360;i++)k.stepSimulation();
      const s=k.snapshots.current;
      s.ship.shield=shield;
      shipCell.setSimulatedInput(0,true);
      for(let i=0;i<120;i++)k.stepSimulation();
      const launch=s.ship.speed;
      shipCell.setSimulatedInput(0,false);
      for(let i=0;i<660;i++)k.stepSimulation();
      results.push([launch,s.ship.speed,s.ship.distance]);
      s.ship.shield=100;
      for(let i=0;i<150;i++)k.stepSimulation();
      expect(s.ship.speed).toBeCloseTo(100);
    }finally{k.dispose();}
  }
  for(let i=0;i<3;i++){
    expect(results[0]![i]!).toBeGreaterThan(results[1]![i]!);
    expect(results[1]![i]!).toBeGreaterThan(results[2]![i]!);
  }
});

it('reduces the engine penalty on a real repair pad without clearing unrelated damage',async()=>{
  await trial('race-damage',true,({kernel,trackCell})=>{
    const s=kernel.snapshots.current,pad=trackCell.getRepairPads()[0]!;
    s.ship.distance=pad.distance-.3;s.ship.lateralOffset=pad.lateralOffset;
    s.ship.speed=86;s.ship.shield=50;
    kernel.stepSimulation();
    expect(s.pickups.health).toBe(1);
    expect(s.ship.shield).toBe(74);
    expect(damageLoss(s,100)).toBeCloseTo(.26*.26*(3-.52)*.14,6);
  });
});
it('one sustained hull scrape costs one collision, not a new penalty every frame',async()=>{
  await trial('race-damage',true,({kernel})=>{
    const s=kernel.snapshots.current;
    s.ship.speed=100;
    Object.assign(s.rivals[0]!,{speed:70,distance:1,lateralOffset:1});
    kernel.stepSimulation();
    const shield=s.ship.shield;
    expect(shield).toBeLessThan(100);
    for(let i=0;i<10;i++)kernel.stepSimulation();
    expect(s.ship.shield).toBe(shield);
  });
});
