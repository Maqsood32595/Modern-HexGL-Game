import { thrustFactor, speedFactor, steeringFactor } from '../../../../shared/upgradeStats';
import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import { STARTER_CRAFT, fleet, DIFFICULTY_PROFILES, getCraftSpec, raceSpec, PHYSICS_CONFIG } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { CraftId } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

export interface TunedPhysicsValues {
  normalMaxSpeed: number;
  boostMaxSpeed: number;
  normalAcceleration: number;
  boostAcceleration: number;
  maxLateralSpeed: number;
  steeringResponse: number;
  shieldCapacity: number;
}

export class CraftTuningChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private unsubs: (() => void)[] = [];

  init(context: CellContext): void {
    this.ctx = context;

    const loaded = context.session.getSaveData();
    context.snapshots.current.tierBonuses = sliceEnabled(loaded.slices, 'tierBonuses');
    if (loaded.selectedCraftId) {
      context.snapshots.current.craftId = loaded.selectedCraftId;
      context.snapshots.current.ship.shield = raceSpec(context.snapshots.current).shieldCapacity;
    }

    this.unsubs.push(
      context.commands.handle('app.selectCraft', ({ craftId }) => {
        if (context.snapshots.current.phase !== 'MENU'||!fleet(context.snapshots.current.rules).some(c=>c.id===craftId)) return;
        const save = context.session.getSaveData();
        const unlockedList = save.unlockedCrafts ?? [STARTER_CRAFT];
        const isUnlocked = unlockedList.includes(craftId);
        if (!isUnlocked) {
          context.events.emit('craft.selected', { craftId, unlocked: false });
          return;
        }
        context.snapshots.current.craftId = craftId;
        context.snapshots.current.ship.shield = raceSpec(context.snapshots.current).shieldCapacity;
        context.session.updateSaveData((d) => {
          d.selectedCraftId = craftId;
        });
        context.events.emit('craft.selected', { craftId, unlocked: true });
      }),
      context.commands.handle('app.unlockCraft', ({ craftId }) => {
        if (context.snapshots.current.phase !== 'MENU'||!fleet(context.snapshots.current.rules).some(c=>c.id===craftId)) return;
        const spec = getCraftSpec(craftId);
        const save = context.session.getSaveData();
        const unlockedList = save.unlockedCrafts ?? [STARTER_CRAFT];
        if (!sliceEnabled(save.slices, 'coinProgression')) return;
        if (craftId !== spec.id || unlockedList.includes(craftId) || save.credits < spec.unlockCost) return;
        const nextSave = context.session.updateSaveData((d) => {
          d.credits -= spec.unlockCost;
          const prev = d.unlockedCrafts ?? [STARTER_CRAFT];
          d.unlockedCrafts = Array.from(new Set([...prev, craftId]));
        });
        context.events.emit('craft.unlocked', { craftId, remainingCredits: nextSave.credits });
      }),
      context.events.on('setup.changed', () => {
        context.snapshots.current.tierBonuses = sliceEnabled(context.session.getSaveData().slices, 'tierBonuses');
        this.resetRun();
      }),
      context.events.on('slice.changed', ({id, enabled}) => {
        if (id !== 'tierBonuses') return;
        context.snapshots.current.tierBonuses = enabled;
        this.resetRun();
      }),
      context.events.on('storage.loaded', (save) => {
        context.snapshots.current.tierBonuses = sliceEnabled(save.slices, 'tierBonuses');
        const cid: CraftId = save.selectedCraftId ?? STARTER_CRAFT;
        const unlockedList = save.unlockedCrafts ?? [STARTER_CRAFT];
        const resolvedId = unlockedList.includes(cid) ? cid : STARTER_CRAFT;
        context.snapshots.current.craftId = resolvedId;
        context.snapshots.current.ship.shield = raceSpec(context.snapshots.current).shieldCapacity;
      }),
    );
  }

  getTunedValues(): TunedPhysicsValues {
    const snap = this.ctx.snapshots.current;
    const spec = raceSpec(snap);
    const diff = DIFFICULTY_PROFILES[snap.difficulty];
    const parts=snap.rules.parts;
    const loss=snap.rules.damageLoss?.(snap,spec.shieldCapacity)??0;
    const thrust=thrustFactor(parts[0])*(1-loss*1.5);
    const drive=speedFactor(parts[1])*(1-loss);
    const handling=steeringFactor(parts[2]);
    return {
      normalMaxSpeed: PHYSICS_CONFIG.normalMaxSpeed * spec.speedMult * diff.playerSpeedMult * snap.rules.pace * drive,
      boostMaxSpeed: PHYSICS_CONFIG.boostMaxSpeed * spec.speedMult * diff.playerSpeedMult * snap.rules.pace * drive,
      normalAcceleration: PHYSICS_CONFIG.normalAcceleration * spec.accelMult * diff.playerSpeedMult * thrust,
      boostAcceleration: PHYSICS_CONFIG.boostAcceleration * spec.accelMult * diff.playerSpeedMult * thrust,
      maxLateralSpeed: PHYSICS_CONFIG.maxLateralSpeed * spec.steerMult * handling,
      steeringResponse: PHYSICS_CONFIG.steeringResponse * spec.steerMult * handling,
      shieldCapacity: spec.shieldCapacity,
    };
  }

  resetRun(): void {
    const spec = raceSpec(this.ctx.snapshots.current);
    this.ctx.snapshots.current.ship.shield = spec.shieldCapacity;
    this.ctx.snapshots.current.previousShip.shield = spec.shieldCapacity;
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }
}
