import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { sliceIds } from '../../kernel/SliceSwitches';

it.each([true,false])('Dodge score penalty enabled=%s', async enabled => {
  await trial('dodge-penalty',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.dodgePenalty).toBe(enabled ? 1 : 0);
    // A regular race uses the separate race score, even on a hull impact.
    snap.score = 400;
    snap.ship.speed = 90;
    Object.assign(snap.rivals[0]!,{distance:2,speed:80,lateralOffset:0});
    kernel.stepSimulation();
    expect(snap.score).toBe(400);
    expect(snap.dodgeScore).toBe(0);
    expect(kernel.session.getSaveData().dodgeRanks).toEqual([]);
  });
});

it('leaves Endless Collection and pickup records alone',async () => {
  await trial('dodge-penalty',true,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    const pad = trackCell.getBoostPads()[0]!;
    snap.ship.distance = pad.distance-.2;
    snap.ship.lateralOffset = pad.lateralOffset;
    snap.ship.speed = 90;
    kernel.stepSimulation();
    expect(snap.rivals).toHaveLength(0);
    expect(snap.pickups.totalSpeed).toBe(1);
    expect(snap.dodgeScore).toBe(0);
    expect(kernel.session.getSaveData().endlessRanks?.[0]?.speed).toBe(1);
    expect(kernel.session.getSaveData().dodgeRanks).toEqual([]);
  },true);
});

it.skipIf(!sliceIds.includes('dodge-traffic')).each([
  {penalty:true, bumps:true, damage:true},
  {penalty:true, bumps:false, damage:false},
  {penalty:false, bumps:true, damage:true},
])('settles each ship exactly once with %o',async ({penalty,bumps,damage}) => {
  const {kernel} = makeHeadlessKernel();
  try {
    await kernel.boot();
    const {commands,events,session,snapshots} = kernel;
    commands.dispatch('app.setSlice',{id:'dodge-traffic',enabled:true});
    commands.dispatch('app.setSlice',{id:'dodge-penalty',enabled:penalty});
    commands.dispatch('app.setSlice',{id:'ship-contact',enabled:bumps});
    commands.dispatch('app.setSlice',{id:'dodge-damage',enabled:damage});
    commands.dispatch('app.startRace',{endless:true});
    const snap = snapshots.current;
    const save = session.getSaveData();
    const losses:number[] = [];
    events.on('traffic.hit', hit=>losses.push(hit.lostPoints));
    for (let i=0;i<361;i++) kernel.stepSimulation();

    function encounter(hit:boolean) {
      const {ship,rivals} = snap;
      const r = rivals[0]!;
      const initial = snap.dodgeScore;
      const expected = hit ? Math.max(0, initial-Number(penalty)) : initial+1;
      // Use the real spawned object. Force a prolonged overlap, separation
      // and a second touch of that exact object before flying past it.
      if (hit) {
        for (let i=0;i<16;i++) {
          Object.assign(ship,{speed:80,lateralOffset:0,lateralVelocity:0});
          Object.assign(r,{speed:80,distance:ship.distance+1,lateralOffset:i===8 ? 7 : 0});
          kernel.stepSimulation();
          expect(snap.dodgeScore).toBe(expected);
        }
      }
      Object.assign(ship,{speed:100,lateralOffset:0,lateralVelocity:0});
      Object.assign(r,{speed:42,distance:ship.distance+6,lateralOffset:7});
      for (let i=0;i<40 && rivals.includes(r);i++) kernel.stepSimulation();
      expect(rivals).not.toContain(r);
      expect(snap.dodgeScore).toBe(expected);
    }
    encounter(true);
    expect(losses).toEqual([0]);
    expect(snap.dodges).toBe(0);
    for (let i=0;i<10;i++) encounter(false);
    expect(snap.dodgeScore).toBe(10);
    encounter(true);
    expect(snap.dodgeScore).toBe(penalty ? 9 : 10);
    expect(snap.dodges).toBe(10);
    expect(losses).toEqual([0,Number(penalty)]);
    encounter(false);
    expect(snap.dodgeScore).toBe(penalty ? 10 : 11);
    expect(snap.dodges).toBe(11);
    const peak = snap.dodgeScore;
    snap.ship.shield = 0;
    encounter(true);
    encounter(true);
    encounter(false);
    expect(snap.dodgeScore).toBe(peak + 1 - 2*Number(penalty));
    expect(snap.phase).toBe('RACING');
    expect(save.dodgeRanks).toHaveLength(1);
    expect(save.dodgeRanks?.[0]?.dodges).toBe(penalty ? peak : peak+1);
    expect(save.endlessRanks).toEqual([]);
    commands.dispatch('app.restartRace',{});
    expect(snap.dodgeScore).toBe(0);
    expect(save.dodgeRanks?.[0]?.dodges).toBe(penalty ? peak : peak+1);
  } finally { kernel.dispose(); }
});
