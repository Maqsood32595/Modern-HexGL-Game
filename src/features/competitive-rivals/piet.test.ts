import { expect, it } from 'vitest';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Competitive rivals enabled=%s', async enabled => {
  await trial('competitive-rivals',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    for (let tick=0;tick<120;tick++) kernel.stepSimulation();
    expect(!!snap.rivals[0]!.plan).toBe(enabled);
    expect(snap.rivals[0]!.speed).toBeCloseTo(enabled ? 36 : 29);
  });
});

it('raises the pace across Easy, Medium and Hard with the same pilot',async () => {
  const distances: number[] = [];
  for (const difficulty of ['normal','hard','expert'] as const) {
    const {kernel} = makeHeadlessKernel();
    try {
      await kernel.boot();
      kernel.commands.dispatch('app.selectDifficulty',{difficulty});
      kernel.commands.dispatch('app.startRace',{});
      for (let i=0;i<1320;i++) kernel.stepSimulation();
      distances.push(kernel.snapshots.current.rivals[0]!.distance);
    } finally { kernel.dispose(); }
  }
  expect(distances[1]! - distances[0]!).toBeGreaterThan(60);
  expect(distances[2]! - distances[1]!).toBeGreaterThan(60);
});

it.each(['normal','hard','expert'] as const)('keeps the leader in contention and attempts passes on %s',async difficulty => {
  const {kernel,shipCell} = makeHeadlessKernel();
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.selectDifficulty',{difficulty});
    kernel.commands.dispatch('app.startRace',{});
    const snap = kernel.snapshots.current;
    let close = 0, ticks = 0, previous = 4, passes = 0;
    let usedBoost = false, recovered = false;
    for (let i=0; i<18000 && snap.phase!=='RESULTS'; i++) {
      const s = snap.ship;
      const slip = Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
      shipCell.setSimulatedInput((slip-3.7*s.lateralOffset)/16,false);
      kernel.stepSimulation();
      if (snap.phase !== 'RACING') continue;
      const leader = Math.max(...snap.rivals.map(r=>r.distance));
      if (Math.abs(s.distance-leader)<50) close++;
      if (snap.position > previous) passes++;
      previous = snap.position;
      const boost = snap.rivals[0]!.plan?.boosting;
      if (boost) usedBoost = true;
      else if (usedBoost) recovered = true;
      ticks++;
    }
    expect(snap.phase).toBe('RESULTS');
    expect(close/ticks).toBeGreaterThan(.75);
    expect(passes).toBeGreaterThan(0);
    expect(recovered).toBe(true);
    if (difficulty === 'expert') expect(snap.position).toBeGreaterThan(1);
  } finally { kernel.dispose(); }
});

it.each([true,false])('leaves Hard winnable with a boosted launch and every pad, contact=%s',async enabled => {
  const {kernel,shipCell,trackCell} = makeHeadlessKernel();
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.setSlice',{id:'ship-contact',enabled});
    kernel.commands.dispatch('app.selectDifficulty',{difficulty:'expert'});
    kernel.commands.dispatch('app.startRace',{});
    const snap = kernel.snapshots.current;
    const pads = trackCell.getBoostPads();
    for (let i=0; i<18000 && snap.phase!=='RESULTS';i++) {
      const s = snap.ship;
      const slip = Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
      const d = s.distance%snap.trackLength;
      const pad = pads.find(p=>p.distance>=d);
      const line = pad && pad.distance-d<110 ? pad.lateralOffset : 0;
      shipCell.setSimulatedInput((slip+3.7*(line-s.lateralOffset))/16,s.distance<300);
      kernel.stepSimulation();
    }
    expect(snap.phase).toBe('RESULTS');
    expect(snap.pickups.totalSpeed).toBe(3*pads.length);
    expect(snap.position).toBe(1);
  } finally { kernel.dispose(); }
});
