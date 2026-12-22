import { describe, expect, it } from 'vitest';
import { CRAFT_CATALOG } from '../../src/config/gameConfig';
import { makeHeadlessKernel } from './memoryTwin';

describe('Garage progression', () => {
  it('only charges once, does not auto-equip and rejects locked or in-race changes', async () => {
    const { kernel } = makeHeadlessKernel();
    try {
      await kernel.boot();
      const { session, commands, snapshots } = kernel;
      const save = session.getSaveData();
      const snap = snapshots.current;
      const first = CRAFT_CATALOG[1]!;
      const purchase = { craftId: first.id };
      commands.dispatch('app.unlockCraft', purchase);
      commands.dispatch('app.selectCraft', purchase);
      expect(save.unlockedCrafts).toEqual(['feisar']);
      session.updateSaveData(d => { d.credits = first.unlockCost + 2300; });
      commands.dispatch('app.unlockCraft', purchase);
      commands.dispatch('app.unlockCraft', purchase);
      expect(save.credits).toBe(2300);
      expect(save.unlockedCrafts).toEqual(['feisar', first.id]);
      expect(snap.craftId).toBe('feisar');
      commands.dispatch('app.selectCraft', purchase);
      expect(save.selectedCraftId).toBe(first.id);
      commands.dispatch('app.startRace', {});
      commands.dispatch('app.unlockCraft', { craftId: 'vortex-s2' });
      commands.dispatch('app.selectCraft', { craftId: 'feisar' });
      expect(save.credits).toBe(2300);
      expect(snap.craftId).toBe(first.id);
      expect(snap.ship.shield).toBe(first.shieldCapacity);
    } finally {
      kernel.dispose();
    }
  });

  it('improves all four physical stats with every tier', () => {
    for (let i = 1; i < CRAFT_CATALOG.length; i++) {
      for (const key of ['speedMult', 'steerMult', 'accelMult', 'shieldCapacity', 'unlockCost'] as const) {
        expect(CRAFT_CATALOG[i]![key]).toBeGreaterThan(CRAFT_CATALOG[i - 1]![key]);
      }
    }
  });
});
