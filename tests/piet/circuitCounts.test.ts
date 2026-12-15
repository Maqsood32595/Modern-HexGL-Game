import {expect,it} from 'vitest';
import {TRACK_CATALOG} from '../../src/config/trackLayoutConfig';
import {makeHeadlessKernel} from '../integration/memoryTwin';

for (const track of TRACK_CATALOG) {
  it('accounts for every actual pad without deductions on '+track.name,async () => {
    const {kernel,shipCell,trackCell} = makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,events,snapshots} = kernel;
      commands.dispatch('app.selectTrack',{trackId:track.id});
      commands.dispatch('app.setSlice',{id:'dodge-traffic',enabled:true});
      commands.dispatch('app.startRace',{});
      const snap = snapshots.current, c = snap.pickups;
      const totalSpeed = trackCell.getBoostPads().length, totalHealth = trackCell.getRepairPads().length;
      expect(c).toMatchObject({speedPads:totalSpeed,healthPads:totalHealth});
      const seen = new Set<string>();
      events.on('pickups.changed',({padId})=>seen.add(snap.lap+'-'+padId));
      let ticks=0, prevSpeed=0, prevHealth=0;
      for (let i=0;i<18000 && snap.phase!=='RESULTS';i++) {
        const s = snap.ship;
        const slip = Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
        shipCell.setSimulatedInput((slip-3.7*s.lateralOffset)/16,false);
        if (snap.phase==='RACING') ticks++;
        kernel.stepSimulation();
        if (c.totalSpeed<prevSpeed || c.totalHealth<prevHealth || c.speed>totalSpeed || c.health>totalHealth) {
          throw Error('Counter regression at tick '+i);
        }
        prevSpeed=c.totalSpeed;
        prevHealth=c.totalHealth;
      }
      expect(snap.phase).toBe('RESULTS');
      expect(snap.elapsedTimeSec).toBeCloseTo(ticks/120,7);
      expect(c.completedLaps).toHaveLength(snap.totalLaps);
      expect(c.totalSpeed+c.missedSpeed).toBe(totalSpeed*snap.totalLaps);
      expect(c.totalHealth+c.missedHealth).toBe(totalHealth*snap.totalLaps);
      expect(c.missedSpeed).toBeGreaterThan(0);
      expect(c.totalSpeed+c.totalHealth).toBe(seen.size);
      expect(c.completedLaps.reduce((n,l)=>n+l.speed,0)).toBe(c.totalSpeed);
      expect(c.completedLaps.reduce((n,l)=>n+l.health,0)).toBe(c.totalHealth);
      commands.dispatch('app.restartRace',{});
      expect(c).toMatchObject({speed:0,health:0,totalSpeed:0,totalHealth:0,missedSpeed:0,missedHealth:0,completedLaps:[]});
    } finally { kernel.dispose(); }
  });
}

it('ignores duplicate triggers, counts a last-edge pickup, and only marks passed pads as missed',async () => {
  const {kernel,trackCell}=makeHeadlessKernel();
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.startRace',{});
    for(let i=0;i<360;i++) kernel.stepSimulation();
    const {ship,pickups:c}=kernel.snapshots.current;
    const [first,second]=trackCell.getBoostPads();
    ship.distance=first!.distance+first!.halfLength-.3;
    ship.speed=100;
    ship.lateralOffset=first!.lateralOffset;
    kernel.stepSimulation();
    kernel.events.emit('track.boostPad',{padId:first!.id,chain:1,speedBoost:0,reserveGain:0});
    expect(c).toMatchObject({speed:1,missedSpeed:0,missedHealth:0});
    ship.distance=second!.distance+second!.halfLength-2;
    ship.lateralOffset=0;
    kernel.stepSimulation();
    expect(c.missedSpeed).toBe(0);
    for(let i=0;i<6;i++) kernel.stepSimulation();
    expect(c).toMatchObject({speed:1,totalSpeed:1,missedSpeed:1,missedHealth:0});
  } finally { kernel.dispose(); }
});

it('makes a missed speed pad cost travel time without changing the race clock',async () => {
  async function segment(offset:number) {
    const {kernel,trackCell}=makeHeadlessKernel();
    try {
      await kernel.boot();
      kernel.commands.dispatch('app.startRace',{});
      for(let i=0;i<360;i++) kernel.stepSimulation();
      const snap=kernel.snapshots.current;
      const pad=trackCell.getBoostPads()[0]!;
      Object.assign(snap.ship,{speed:100,distance:pad.distance-9,lateralOffset:offset});
      let ticks=0;
      while (snap.ship.distance<pad.distance+80 && ticks<180) {kernel.stepSimulation(); ticks++;}
      expect(snap.elapsedTimeSec).toBeCloseTo(ticks/120,9);
      expect(snap.pickups.speed).toBe(offset ? 0 : 1);
      return snap.elapsedTimeSec;
    } finally {kernel.dispose();}
  }
  expect(await segment(7)).toBeGreaterThan(await segment(0));
});
