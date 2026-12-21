import { describe, expect, it } from 'vitest';
import { LocalPortalAdapter, SaveRepository } from '../../src/cells/portal-sdk-cell';
import { sliceEnabled, switchIds, slices } from '../../src/kernel/SliceSwitches';
import { makeHeadlessKernel } from '../integration/memoryTwin';

describe('PIET | switch isolation and storage', () => {
  it.each(switchIds)('can turn %s off and back on without mutating another preference', async id => {
    const {kernel} = makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,session,events} = kernel;
      const seen:string[] = [];
      events.on('slice.changed', msg => seen.push(msg.id));
      const save = session.getSaveData();
      expect(sliceEnabled(save.slices,id)).toBe(slices[id]!.defaultOn);
      for (const enabled of [false,false,true,true]) {
        commands.dispatch('app.setSlice',{id,enabled});
        expect(save.slices).toEqual({[id]:enabled});
        expect(sliceEnabled(save.slices,id)).toBe(enabled);
      }
      expect(seen).toEqual([id,id]);
      commands.dispatch('app.startRace',{});
      commands.dispatch('app.togglePause',{});
      commands.dispatch('app.setSlice',{id,enabled:false});
      expect(sliceEnabled(save.slices,id)).toBe(true);
    } finally { kernel.dispose(); }
  });

  it('ignores old mode selectors without losing the rest of a saved setup', async () => {
    const {kernel} = makeHeadlessKernel();
    try {
      await kernel.boot();
      for (const previous of [true,false]) {
        kernel.commands.dispatch('app.useSetup',{setup:'A',replace:{
          endless:false,'dodge-traffic':previous, pickupHud:false, endlessRanks:true,
        }});
        expect(kernel.session.getSaveData().slices).toEqual({pickupHud:false,endlessRanks:true});
        kernel.commands.dispatch('app.startRace',{endless:true});
        expect(kernel.snapshots.current.phase).toBe('COUNTDOWN');
        expect(kernel.snapshots.current.rules.dodgeMode).toBe(false);
        kernel.commands.dispatch('app.returnToMenu',{});
      }
    } finally {kernel.dispose();}
  });

  it('keeps settings separate while sharing one garage, and rejects mid-race changes', async () => {
    const {kernel} = makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,session,snapshots} = kernel;
      session.updateSaveData(d => { d.credits=560; });
      commands.dispatch('app.setSlice',{id:'tierBonuses',enabled:false});
      commands.dispatch('app.useSetup',{setup:'B'});
      expect(snapshots.current.tierBonuses).toBe(true);
      commands.dispatch('app.unlockCraft',{craftId:'phantom-x1'});
      commands.dispatch('app.setSlice',{id:'garage3d',enabled:false});
      commands.dispatch('app.useSetup',{setup:'A'});
      const save = session.getSaveData();
      expect(save.credits).toBe(310);
      expect(save.unlockedCrafts).toContain('phantom-x1');
      expect(save.slices).toEqual({tierBonuses:false});
      expect(snapshots.current.tierBonuses).toBe(false);
      const adapter = new LocalPortalAdapter();
      adapter.loadSave = async () => JSON.stringify(save);
      const loaded = await new SaveRepository(adapter).load();
      expect(loaded.otherSlices?.garage3d).toBe(false);
      expect(loaded.slices).toEqual(save.slices);
      commands.dispatch('app.startRace',{});
      commands.dispatch('app.useSetup',{setup:'B'});
      expect(session.getSaveData().setup).toBe('A');
    } finally { kernel.dispose(); }
  });

  it('preserves hidden preferences and owned ships with rewards and tier bonuses disabled',async () => {
    const {kernel} = makeHeadlessKernel();
    try {
      await kernel.boot();
      const {commands,session,snapshots} = kernel;
      const save = session.getSaveData();
      const snap = snapshots.current;
      session.updateSaveData(d => { d.credits = 3000; d.bestRaceSec = 80; });
      commands.dispatch('app.setSlice',{id:'webgpu',enabled:true});
      commands.dispatch('app.setSlice',{id:'garage3d',enabled:false});
      expect(sliceEnabled(save.slices,'webgpu')).toBe(false);
      commands.dispatch('app.setSlice',{id:'garage3d',enabled:true});
      expect(sliceEnabled(save.slices,'webgpu')).toBe(true);
      commands.dispatch('app.unlockCraft',{craftId:'halo-gt'});
      commands.dispatch('app.setSlice',{id:'coinProgression',enabled:false});
      commands.dispatch('app.unlockCraft',{craftId:'phantom-x1'});
      expect(save.credits).toBe(1200);
      expect(save.unlockedCrafts).toEqual(['hex-mk1f','halo-gt']);
      commands.dispatch('app.setSlice',{id:'tierBonuses',enabled:false});
      commands.dispatch('app.setSlice',{id:'mixedGrid',enabled:false});
      commands.dispatch('app.selectCraft',{craftId:'halo-gt'});
      commands.dispatch('app.startRace',{dodge:true});
      expect(snap.phase).toBe('MENU');
      commands.dispatch('app.startRace',{});
      expect(snap.craftId).toBe('halo-gt');
      expect(snap.ship.shield).toBe(100);
      expect(snap.rivals.every(r => r.craftId === 'hex-mk1f')).toBe(true);
      for (let tick=0;tick<18000 && snap.phase!=='RESULTS';tick++) kernel.stepSimulation();
      expect(snap.phase).toBe('RESULTS');
      expect(snap.creditsEarned).toBe(0);
      expect(save.credits).toBe(1200);
      commands.dispatch('app.returnToMenu',{});
      commands.dispatch('app.setSlice',{id:'tierBonuses',enabled:true});
      expect(snap.ship.shield).toBe(160);
      commands.dispatch('app.setSlice',{id:'endlessRanks',enabled:false});
      commands.dispatch('app.startRace',{endless:true});
      for (let tick=0;tick<1200;tick++) kernel.stepSimulation();
      expect(snap.pickups.totalSpeed).toBeGreaterThan(0);
      expect(save.endlessRanks).toEqual([]);
    } finally { kernel.dispose(); }
  });

  it('round trips explicit preferences and ignores invalid rankings in a memory-only adapter',async () => {
    const adapter = new LocalPortalAdapter();
    let raw = JSON.stringify({
      slices:{garage3d:false,webgpu:true,unknown:true,coinProgression:'false'},
      dodgeRanks:[null, {callsign:'NO',craftId:'feisar',dodges:-9,circuits:0},
        {callsign:'YES',craftId:'feisar',dodges:19,circuits:2}],
      endlessRanks:[null,{speed:-1},{callsign:'ACE',craftId:'feisar',speed:21,health:3,circuits:4},
        {callsign:'TWO',craftId:'feisar',speed:20,health:13,circuits:7},
        {callsign:'ONE',craftId:'feisar',speed:21,health:6,circuits:5}],
    });
    adapter.loadSave = async () => raw;
    adapter.saveData = async (_key,payload) => {raw=payload; return true;};
    const repo = new SaveRepository(adapter);
    const save = await repo.load();
    expect(save.slices).toEqual({garage3d:false,webgpu:true});
    expect(save.dodgeRanks).toEqual([{callsign:'YES',craftId:'feisar',dodges:19,circuits:2}]);
    expect(save.endlessRanks?.map(r => r.callsign)).toEqual(['ONE','ACE','TWO']);
    expect(await repo.save(save)).toBe(true);
    expect(await repo.load()).toEqual(save);
  });
});
