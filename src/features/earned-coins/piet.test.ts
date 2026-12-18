import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { sliceIds } from '../../kernel/SliceSwitches';
import { CRAFT_CATALOG } from '../../config/gameConfig';
it.each([true,false])('Challenge economy enabled=%s', async enabled => {
  await trial('earned-coins',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(!!snap.rules.coinRates).toBe(enabled);
    expect(snap.rules.coinRates?.normal.finish).toBe(enabled ? 15 : undefined);
  });
});

const tiers = [
  {difficulty:'normal', finish:15, podium:[15,8,4], clean:4, pads:23, streak:2, reach:2.15},
  {difficulty:'hard',   finish:16, podium:[17,9,5], clean:4, pads:25, streak:2, reach:1.9},
  {difficulty:'expert', finish:17, podium:[19,10,6],clean:4, pads:27, streak:2, reach:1.65},
] as const;

for (const tier of tiers) {
  const {difficulty, finish, podium, clean, pads, streak, reach}=tier;

  it('pays only for contact-free laps, once per finish on '+difficulty, async ()=>{
    const {kernel,shipCell}=makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,events,session,snapshots}=kernel;
      const snap=snapshots.current;
      commands.dispatch('app.selectDifficulty',{difficulty});
      commands.dispatch('app.setSlice',{id:'rail-damage',enabled:false});
      commands.dispatch('app.setSlice',{id:'ship-contact',enabled:false});
      session.updateSaveData(save=>{save.credits=47;});
      const laps:boolean[]=[];
      let result=0;
      events.on('lap.completed',event=>laps.push(event.cleanLap));
      events.on('race.finished',event=>{result+=event.creditsEarned;});
      commands.dispatch('app.startRace',{});
      for(let i=0;i<360;i++) kernel.stepSimulation();
      events.emit('ship.contact',{offset:0,distance:0,side:1,impulse:7});
      let scraped=false;
      for(let i=0;i<18000 && snap.phase!=='RESULTS';i++) {
        const s=snap.ship;
        if(snap.lap===2 && !scraped) {
          s.lateralOffset=snap.track.halfWidth;
          s.lateralVelocity=10;
          scraped=true;
        }
        const slip=Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
        shipCell.setSimulatedInput((slip-3.7*s.lateralOffset)/16,false);
        kernel.stepSimulation();
      }
      expect(snap.phase).toBe('RESULTS');
      expect(laps).toEqual([false,false,true]);
      expect(snap.ship.shield).toBe(100);
      expect(result).toBe(finish + clean + (podium[snap.position-1] ?? 0));
      expect(session.getSaveData().credits).toBe(47+result);
      const price=CRAFT_CATALOG[1]!.unlockCost;
      expect(finish+3*clean+podium[0]).toBeLessThan(price);
      commands.dispatch('app.returnToMenu',{});
      commands.dispatch('app.setSlice',{id:'earned-coins',enabled:false});
      commands.dispatch('app.unlockCraft',{craftId:'phantom-x1'});
      expect(session.getSaveData().credits).toBe(47+result);
      expect(session.getSaveData().unlockedCrafts).not.toContain('phantom-x1');
    } finally {kernel.dispose();}
  });

  for (const endless of [true,false]) {
    it('tiers pad and streak coins on '+difficulty+' endless='+endless,async ()=>{
      const {kernel,trackCell}=makeHeadlessKernel();
      try {
        await kernel.boot();
        const {commands,events,session,snapshots}=kernel;
        const snap=snapshots.current;
        commands.dispatch('app.selectDifficulty',{difficulty});
        const payouts=endless?'endless-payouts':'race-payouts';
        for(const id of [payouts,'streak-bonus']) commands.dispatch('app.setSlice',{id,enabled:true});
        commands.dispatch('app.startRace',{endless});
        for(let i=0;i<360;i++) kernel.stepSimulation();
        for(const pad of trackCell.getBoostPads().slice(0,5))
          events.emit('pickups.changed',{kind:'speed',padId:pad.id});
        events.emit('pickups.changed',{kind:'health',padId:trackCell.getRepairPads()[0]!.id});
        const expected=(sliceIds.includes(payouts)?Math.floor(6*pads/20):0)+(sliceIds.includes('streak-bonus')?streak:0);
        expect(snap.pickupCoins).toBe(expected);
        expect(session.getSaveData().credits).toBe(expected);
        // A health pickup is worth the same as a speed pickup. The first
        // six above already include the optional streak, so add only health.
        for(let i=6;i<20;i++) events.emit('pickups.changed',{kind:'health',padId:'repair-'+i});
        const total=(sliceIds.includes(payouts)?pads:0)+(sliceIds.includes('streak-bonus')?streak:0);
        expect(snap.pickupCoins).toBe(total);
        commands.dispatch('app.restartRace',{});
        expect(snap.pickupCoins).toBe(0);
        expect(session.getSaveData().credits).toBe(total);
      } finally {kernel.dispose();}
    });
  }

  if (sliceIds.includes('gold-tokens')) it('requires precise flying on '+difficulty,async ()=>{
    const {kernel,trackCell}=makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,snapshots}=kernel;
      commands.dispatch('app.selectDifficulty',{difficulty});
      commands.dispatch('app.setSlice',{id:'gold-tokens',enabled:true});
      commands.dispatch('app.startRace',{endless:true});
      for(let i=0;i<360;i++) kernel.stepSimulation();
      const snap=snapshots.current;
      const mid=(trackCell.getBoostPads()[0]!.distance+trackCell.getBoostPads()[1]!.distance)/2;
      for(const [delta,offset,total] of [[-16,reach+.1,0],[0,reach-.1,1],[16,0,2]] as const) {
        Object.assign(snap.ship,{distance:mid+delta-.25,lateralOffset:offset,lateralVelocity:0,speed:100});
        kernel.stepSimulation();
        expect(snap.pickupCoins).toBe(total);
      }
    } finally {kernel.dispose();}
  });
}
