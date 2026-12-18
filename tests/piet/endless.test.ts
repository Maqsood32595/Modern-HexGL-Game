import { describe, expect, it } from 'vitest';
import { sliceIds } from '../../src/kernel/SliceSwitches';
import { TRACK_CATALOG } from '../../src/config/trackLayoutConfig';
import { makeHeadlessKernel } from '../integration/memoryTwin';

describe('PIET | continuous collection', () => {
  for (const start of TRACK_CATALOG) {
    it('loops twice from ' + start.name + ' with real steering and pad sweeps', async () => {
      const {kernel, shipCell, trackCell} = makeHeadlessKernel();
      try {
        await kernel.boot();
        const {commands, events, session, snapshots} = kernel;
        const snap = snapshots.current;
        const counts = snap.pickups;
        const order: string[] = [];
        let finished = 0, started = 0, eliminated = 0, speed = 0, health = 0;
        events.on('race.finished', () => finished++);
        events.on('race.started', () => started++);
        events.on('race.crashed', () => eliminated++);
        events.on('pickups.changed', ({kind}) => kind === 'speed' ? speed++ : health++);
        events.on('endless.advanced', ({trackId}) => order.push(trackId));
        commands.dispatch('app.selectTrack', {trackId: start.id});
        commands.dispatch('app.startRace', {endless:true});
        for (let i=0; i<360; i++) kernel.stepSimulation();
        for (let lap=0; lap<2*TRACK_CATALOG.length; lap++) {
          const expected = TRACK_CATALOG[(TRACK_CATALOG.indexOf(start)+lap)%TRACK_CATALOG.length]!;
          expect(snap.trackId).toBe(expected.id);
          expect(snap.phase).toBe('RACING');
          expect(snap.rivals).toHaveLength(0);
          expect(counts).toMatchObject({speed:0,health:0,speedPads:expected.boostPadFractions.length,healthPads:expected.repairPadFractions.length});
          const pads = [...trackCell.getBoostPads(), ...trackCell.getRepairPads()].sort((a,b) => a.distance-b.distance);
          const before = snap.elapsedTimeSec;
          const startSpeed = speed, startHealth = health;
          for (let tick=0; tick<15000 && snap.lap === lap+1; tick++) {
            const s = snap.ship;
            const pad = pads.find(p => p.distance >= s.distance);
            const target = pad && pad.distance - s.distance < 115 ? pad.lateralOffset : 0;
            const slip = Math.max(-9,Math.min(9,snap.track.curvature*s.speed**2*.043));
            const steer = (slip + (target-s.lateralOffset)*3.5)/16;
            shipCell.setSimulatedInput(Math.max(-1,Math.min(1,steer)),false);
            kernel.stepSimulation();
          }
          expect(snap.lap).toBe(lap+2);
          expect(snap.ship.distance).toBeLessThan(2);
          expect(snap.ship.speed).toBeGreaterThan(35);
          expect(snap.elapsedTimeSec).toBeGreaterThan(before);
          expect(speed-startSpeed).toBeGreaterThan(0);
          expect(health-startHealth).toBeGreaterThan(0);
          expect(speed-startSpeed).toBeLessThanOrEqual(expected.boostPadFractions.length);
          expect(health-startHealth).toBeLessThanOrEqual(expected.repairPadFractions.length);
          expect(counts).toMatchObject({totalSpeed:speed,totalHealth:health});
          const expectedCoins=!sliceIds.includes('endless-payouts') ? 0
            : snap.rules.coinRates ? Math.floor((speed+health)*23/20) : speed*5+health*3;
          expect(snap.pickupCoins).toBe(expectedCoins);
          expect(session.getSaveData().credits).toBe(expectedCoins);
          expect(session.getSaveData().endlessRanks).toEqual([expect.objectContaining({speed,health,circuits:lap+1})]);
        }
        expect(order).toHaveLength(2*TRACK_CATALOG.length);
        expect([started,finished,eliminated]).toEqual([1,0,0]);
        expect(session.getSaveData()).toMatchObject({credits:snap.pickupCoins, bestRaceSec:null,bestLapSec:null,leaderboard:[]});
        commands.dispatch('app.returnToMenu',{});
        expect(snap.trackId).toBe(start.id);
        expect(snap.endless).toBe(false);
        expect(snap.rivals).toHaveLength(3);
        expect(counts.totalHealth + counts.totalSpeed).toBe(0);
      } finally { kernel.dispose(); }
    }, 30000);
  }

  it('survives shield depletion, counts full health hits once, and records only eight distinct runs', async () => {
    const {kernel,shipCell} = makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,events,session,snapshots} = kernel;
      const snap = snapshots.current;
      commands.dispatch('app.startRace',{endless:true});
      for (let run=0;run<11;run++) {
        if (run) commands.dispatch('app.restartRace',{});
        for (let i=0;i<360;i++) kernel.stepSimulation();
        for (let i=0;i<2;i++) events.emit('track.repairPad',{padId:'health',shieldGain:0});
        expect(snap.pickups.health).toBe(1);
        for (let i=0;i<run;i++) events.emit('track.boostPad',{padId:String(i),speedBoost:0,reserveGain:0,chain:1});
      }
      expect(session.getSaveData().endlessRanks?.map(r=>r.speed)).toEqual([10,9,8,7,6,5,4,3]);
      shipCell.setSimulatedInput(-1,false);
      for (let i=0;i<3200;i++) kernel.stepSimulation();
      expect(snap.ship.shield).toBe(0);
      expect(snap.phase).toBe('RACING');
      const distance = snap.ship.distance;
      for (let i=0;i<360;i++) kernel.stepSimulation();
      expect(snap.ship.distance).toBeGreaterThan(distance);
      expect(snap.crashReason).toBeNull();
    } finally { kernel.dispose(); }
  });
});
