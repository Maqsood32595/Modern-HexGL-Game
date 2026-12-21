import {expect,it} from 'vitest';
import {makeHeadlessKernel} from '../../../tests/integration/memoryTwin';
import {circuits} from '../../config/trackLayoutConfig';
import {sliceIds} from '../../kernel/SliceSwitches';

async function twin() {
  const {kernel} = makeHeadlessKernel();
  await kernel.boot();
  const {commands,session,snapshots} = kernel;
  const s = snapshots.current;
  const ticks = (n:number) => { for (let i=0;i<n;i++) kernel.stepSimulation(); };
  function finish(place=1) {
    s.position = place;
    commands.dispatch('app.forcePhaseForTest',{phase:'FINISHED',elapsedTimeSec:54});
    expect(s.phase).toBe('RESULTS');
  }
  return {kernel,commands,session,s,ticks,finish};
}

it.each([true,false])('waits for Next Race, respects platform pauses and wraps in circuit order, frontier=%s',async enabled=>{
  const {kernel,commands,s,ticks,finish,session} = await twin();
  try {
    commands.dispatch('app.setSlice',{id:'frontier-circuits',enabled});
    commands.dispatch('app.selectDifficulty',{difficulty:'expert'});
    const tracks=circuits(s.rules);
    for (let i=0;i<tracks.length;i++) {
      if (!i) commands.dispatch('app.startRace',{});
      expect(s.trackId).toBe(tracks[i]!.id);
      finish();
      ticks(3600);
      expect(s.phase).toBe('RESULTS');
      expect(s.trackId).toBe(tracks[i]!.id);
      commands.dispatch('app.setPauseReason',{reason:'ADVERTISEMENT',active:true});
      commands.dispatch('app.nextRace',{});
      ticks(900);
      expect(s.phase).toBe('RESULTS');
      commands.dispatch('app.setPauseReason',{reason:'ADVERTISEMENT',active:false});
      ticks(1000);
      expect(s.phase).toBe('RESULTS');
      commands.dispatch('app.nextRace',{});
      commands.dispatch('app.nextRace',{}); // A double tap must not skip a circuit.
      expect(s.phase).toBe('COUNTDOWN');
      expect(s.difficulty).toBe('expert');
      expect(s.trackId).toBe(tracks[(i+1)%tracks.length]!.id);
      expect(session.getSaveData().selectedTrackId).toBe(s.trackId);
      expect(s.lap).toBe(1);
    }
  } finally {kernel.dispose();}
});

it.each(['second','off','solo','endless','menu','retry'])('ignores Next Race after %s',async kind=>{
  const {kernel,commands,s,ticks,finish} = await twin();
  try {
    if (kind==='solo' && !s.rules.solo) return;
    if (kind==='off') commands.dispatch('app.setSlice',{id:'winner-advance',enabled:false});
    commands.dispatch('app.startRace',{solo:kind==='solo',endless:kind==='endless'});
    const track = s.trackId;
    finish(kind==='second'?2:1);
    ticks(60);
    if (kind==='menu') commands.dispatch('app.returnToMenu',{});
    if (kind==='retry') commands.dispatch('app.restartRace',{});
    commands.dispatch('app.nextRace',{});
    ticks(1000);
    expect(s.phase).toBe(kind==='menu'?'MENU':kind==='retry'?'RACING':'RESULTS');
    expect(s.trackId).toBe(track);
  } finally {kernel.dispose();}
});

it.skipIf(!sliceIds.includes('championships'))('saves stars before advancing and stops after the last Career race', async()=>{
  const {kernel,commands,session,s,ticks,finish} = await twin();
  try{
    commands.dispatch('app.startRace',{career:0});
    for(let i=0;i<40;i++){
      expect(s.career).toBe(i);
      expect(s.trackId).toBe(s.rules.event!(i,session.getSaveData(),s.rules)?.trackId);
      finish();
      ticks(1200);
      expect(s.phase).toBe('RESULTS');
      commands.dispatch('app.nextRace',{});
      expect(session.getSaveData().stars?.[i]).toBeGreaterThanOrEqual(2);
      expect(s.phase).toBe(i===39?'RESULTS':'COUNTDOWN');
    }
  } finally {kernel.dispose();}
});

it('settles a complete race once and carries the wallet into a fresh grid',async()=>{
  const {kernel,shipCell}=makeHeadlessKernel();
  try {
    await kernel.boot();
    const {commands,events,session,snapshots}=kernel;
    const snap=snapshots.current;
    let finishes=0;
    events.on('race.finished',()=>{finishes++;});
    commands.dispatch('app.startRace',{});
    const initial=snap.trackId;
    // Give the test driver a clear track. The actual lap, checkpoint, ranking and payout code runs.
    for (const rival of snap.rivals) rival.distance-=snap.trackLength;
    for(let tick=0;tick<18000 && snap.phase!=='RESULTS';tick++){
      const ship=snap.ship;
      const slip=Math.max(-9,Math.min(9,snap.track.curvature*ship.speed**2*.043));
      shipCell.setSimulatedInput((slip-3.7*ship.lateralOffset)/16,false);
      kernel.stepSimulation();
    }
    expect(snap.phase).toBe('RESULTS');
    expect(snap.position).toBe(1);
    expect(snap.pickups.completedLaps).toHaveLength(snap.totalLaps);
    const earned=session.getSaveData().credits;
    expect(earned).toBeGreaterThan(0);
    for(let i=0;i<3600;i++)kernel.stepSimulation();
    expect(snap.phase).toBe('RESULTS');
    expect(snap.trackId).toBe(initial);
    commands.dispatch('app.nextRace',{});
    expect(finishes).toBe(1);
    expect(snap.phase).toBe('COUNTDOWN');
    expect(snap.trackId).not.toBe(initial);
    expect(snap.pickups.completedLaps).toHaveLength(0);
    expect(snap.creditsEarned).toBe(0);
    expect(session.getSaveData().credits).toBe(earned);
  }finally{kernel.dispose();}
});
