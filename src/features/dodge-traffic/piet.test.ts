import { expect, it } from 'vitest';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';

async function run(dodge:boolean, check:(twin: ReturnType<typeof makeHeadlessKernel>)=>void) {
  const twin = makeHeadlessKernel();
  const {kernel} = twin;
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.startRace',{endless:true,dodge});
    for (let i=0;i<360;i++) kernel.stepSimulation();
    check(twin);
  } finally { kernel.dispose(); }
}

it('chooses a fresh mode on every launch and keeps it on restart in either setup', async () => {
  const {kernel} = makeHeadlessKernel();
  try {
    await kernel.boot();
    const {commands,snapshots,session} = kernel;
    const s = snapshots.current;
    for (const setup of ['A','B'] as const) {
      commands.dispatch('app.useSetup',{setup});
      const before = {...session.getSaveData().slices};
      for (const [endless,dodge] of [[true,true],[true,false],[true,true],[false,false]] as const) {
        commands.dispatch('app.startRace',{endless,dodge});
        for (let run=0;run<2;run++) {
          if (run) commands.dispatch('app.restartRace',{});
          expect(s.phase).toBe('COUNTDOWN');
          for (let i=0;i<362;i++) kernel.stepSimulation();
          expect(s.rules.dodgeMode).toBe(dodge);
          if (endless) expect(s.rivals.length > 0).toBe(dodge);
        }
        commands.dispatch('app.returnToMenu',{});
        expect(s.rules.dodgeMode).toBe(false);
        expect(session.getSaveData().slices).toEqual(before);
      }
    }
  } finally {kernel.dispose();}
});

it.each([true,false])('Dodge traffic enabled=%s', async enabled => {
  await run(enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    kernel.stepSimulation();
    expect(snap.rules.dodgeMode).toBe(enabled);
    expect(snap.rivals.length).toBe(enabled ? 1 : 0);
    if (!enabled) return;
    const save = kernel.session.getSaveData();
    const first = snap.rivals[0]!;
    expect(first.distance).toBeGreaterThanOrEqual(155);
    snap.ship.speed = 100;
    const firstSpeed = first.speed;
    const before = snap.ship.shield;
    const hits:number[] = [];
    kernel.events.on('traffic.hit',m => hits.push(m.damage));
    snap.ship.distance = first.distance - 1;
    snap.ship.lateralOffset = first.lateralOffset;
    kernel.stepSimulation();
    snap.ship.lateralOffset = first.lateralOffset > 0 ? -7 : 7;
    snap.ship.distance = first.distance + 7;
    kernel.stepSimulation();
    const damage = Math.round(snap.rules.trafficDamage*(1+(100- firstSpeed)/100));
    expect(hits).toEqual([damage]);
    expect(snap.ship.shield).toBeCloseTo(before-damage);
    expect(snap.dodges).toBe(0);
    expect(save.dodgeRanks).toEqual([]);
    for (let count=1; count<=2; count++) {
      const next = snap.rivals[0]!;
      snap.ship.distance = next.distance - 6;
      snap.ship.lateralOffset = next.lateralOffset > 0 ? -7 : 7;
      for (let i=0;i<70;i++) kernel.stepSimulation();
      expect(snap.dodges).toBe(count);
      expect(save.dodgeRanks).toHaveLength(1);
      expect(save.dodgeRanks![0]!.dodges).toBe(count);
    }
    expect(save.endlessRanks).toEqual([]);
    kernel.commands.dispatch('app.restartRace',{});
    expect(snap.dodges).toBe(0);
    expect(save.dodgeRanks![0]!.dodges).toBe(2);
  });
});

it('maintains a single live record across all circuits, including zero shield and disabled bumps', async () => {
  await run(true,({kernel,shipCell}) => {
    const snap = kernel.snapshots.current;
    snap.rules.shipContact = false;
    snap.ship.shield = 0;
    let passes = 0, score = 0, best = 0;
    kernel.events.on('traffic.hit', ({lostPoints}) => {
      expect(lostPoints).toBe(Math.min(score,snap.rules.dodgePenalty));
      score -= lostPoints;
    });
    kernel.events.on('traffic.dodged', msg => {
      expect(msg.count).toBe(++passes);
      best = Math.max(best,++score);
    });
    const seen = new Set<number>();
    for (let i=0; i<22000 && snap.lap<=4; i++) {
      const s = snap.ship;
      const slip = Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
      const target = (snap.rivals[0]?.lateralOffset ?? 0) > 0 ? -5 : 5;
      shipCell.setSimulatedInput((slip + (target-s.lateralOffset)*3)/16, i % 650<240);
      kernel.stepSimulation();
      if (snap.rivals.length>3) throw Error('Exceeded fleet budget');
      for (const r of snap.rivals) {
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        expect(r.distance-s.distance).toBeGreaterThanOrEqual(Math.max(155,1.25*(s.speed-r.speed))-.01);
      }
    }
    expect(snap.lap).toBe(5);
    expect(snap.phase).toBe('RACING');
    expect(passes).toBeGreaterThan(10);
    expect(snap.dodgeScore).toBe(score);
    expect(kernel.session.getSaveData().dodgeRanks).toEqual([expect.objectContaining({dodges:best,circuits:4})]);
    expect(kernel.session.getSaveData().endlessRanks).toEqual([]);
  });
},15000);

it.each([0,10])('charges one hit per ship, preserves Endless at zero and allows repairs with damage %i',async scale => {
  await run(true,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    snap.rules.trafficDamage = scale;
    snap.rules.shipContact = false;
    snap.ship.shield = 5;
    kernel.stepSimulation();
    const r = snap.rivals[0]!;
    let hits = 0;
    kernel.events.on('traffic.hit',() => hits++);
    Object.assign(r,{lateralOffset:0, speed:48, distance:3});
    snap.ship.speed = 48;
    for (let tick=0;tick<20;tick++) kernel.stepSimulation();
    expect(hits).toBe(1);
    expect(snap.dodges).toBe(0);
    expect(snap.ship.shield).toBe(scale ? 0 : 5);
    expect(snap.phase).toBe('RACING');
    const pad = trackCell.getRepairPads()[0]!;
    snap.ship.distance = pad.distance-.1;
    snap.ship.lateralOffset = pad.lateralOffset;
    kernel.stepSimulation();
    expect(snap.ship.shield).toBeGreaterThan(5);
  });
});
