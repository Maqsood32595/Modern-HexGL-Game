import { expect, it } from 'vitest';
import { LocalPortalAdapter, SaveRepository } from '../../src/cells/portal-sdk-cell';
import { fleet, garageFleet, raceSpec } from '../../src/config/gameConfig';
import { makeHeadlessKernel } from '../integration/memoryTwin';

it('orders the eight ships by price and leaves the same flagship in the small garage', () => {
  const full = fleet({expandedFleet:true});
  const core = fleet({expandedFleet:false});
  const order = ['feisar','halo-gt','talon','dart','ray','vortex-s2','phantom-x1','hex-mk1f'];
  const active = order.filter(id=>full.some(c=>c.id===id));
  expect(full.map(s=>s.id)).toEqual(active);
  const prices = [0,250,500,850,1800,2300,2950,3750];
  expect(full.map(s=>s.unlockCost)).toEqual(active.map(id=>prices[order.indexOf(id)]));
  expect(core.map(s=>s.id)).toEqual(['feisar','halo-gt','vortex-s2','phantom-x1','hex-mk1f']);
  expect(garageFleet({expandedFleet:true},false)[0]!.id).toBe('hex-mk1f');
  expect(garageFleet({expandedFleet:true},true)).toBe(full);
  expect(raceSpec({craftId:'hex-mk1f',tierBonuses:false})).toBe(full[0]);
  expect(raceSpec({craftId:'hex-mk1f',tierBonuses:true}).shieldCapacity).toBe(185);
});

it('protects purchases and keeps previously upgraded HEX ships across a save migration', async () => {
  for (const investment of [0,2]) {
    const adapter=new LocalPortalAdapter();
    let raw=JSON.stringify({schemaVersion:2, credits:64, unlockedCrafts:['hex-mk1f','phantom-x1'],
      selectedCraftId:'hex-mk1f', parts:{'hex-mk1f':[investment],'phantom-x1':[0,2]}});
    adapter.loadSave=async()=>raw;
    adapter.saveData=async(_key,data)=>{raw=data;return true;};
    const repo=new SaveRepository(adapter);
    const next=await repo.load();
    expect(next.credits).toBe(64);
    expect(next.unlockedCrafts).toContain('feisar');
    expect(next.unlockedCrafts).toContain('phantom-x1');
    expect(next.selectedCraftId).toBe(investment?'hex-mk1f':'feisar');
    expect(next.unlockedCrafts?.includes('hex-mk1f')).toBe(!!investment);
    expect(next.parts?.['phantom-x1']).toEqual([0,2]);
    expect(next.parts?.['hex-mk1f']).toEqual([investment]);
    await repo.save(next);
    expect(await repo.load()).toEqual(next);
  }
});

it('charges once for HEX, retains its unlock without upgrades, and never grants it by changing layout', async () => {
  const {kernel:k}=makeHeadlessKernel();
  try {
    await k.boot();
    const d=k.session.getSaveData();
    expect(d.selectedCraftId).toBe('feisar');
    const pick={craftId:'hex-mk1f'} as const;
    k.session.updateSaveData(save=>{save.credits=3749;});
    k.commands.dispatch('app.setSlice',{id:'tierOrder',enabled:false});
    k.commands.dispatch('app.unlockCraft',pick);
    k.commands.dispatch('app.selectCraft',pick);
    expect(d.selectedCraftId).toBe('feisar');
    k.session.updateSaveData(save=>{save.credits++;});
    k.commands.dispatch('app.unlockCraft',pick);
    k.commands.dispatch('app.unlockCraft',pick);
    k.commands.dispatch('app.selectCraft',pick);
    expect(d.credits).toBe(0);
    expect(d.selectedCraftId).toBe('hex-mk1f');
    const a=new LocalPortalAdapter();
    a.loadSave=async()=>JSON.stringify(d);
    expect((await new SaveRepository(a).load()).selectedCraftId).toBe('hex-mk1f');
  } finally { k.dispose(); }
});
