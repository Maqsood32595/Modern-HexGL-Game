import { DIFFICULTY_PROFILES, getCraftSpec, PHYSICS_CONFIG } from '../../../../config/gameConfig';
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
    if (loaded.selectedCraftId) {
      context.snapshots.current.craftId = loaded.selectedCraftId;
      context.snapshots.current.ship.shield = getCraftSpec(loaded.selectedCraftId).shieldCapacity;
    }

    this.unsubs.push(
      context.commands.handle('app.selectCraft', ({ craftId }) => {
        if (context.snapshots.current.phase !== 'MENU') return;
        const save = context.session.getSaveData();
        const unlockedList = save.unlockedCrafts ?? ['hex-mk1f'];
        const isUnlocked = unlockedList.includes(craftId);
        if (!isUnlocked) {
          context.events.emit('craft.selected', { craftId, unlocked: false });
          return;
        }
        context.snapshots.current.craftId = craftId;
        context.snapshots.current.ship.shield = getCraftSpec(craftId).shieldCapacity;
        context.session.updateSaveData((d) => {
          d.selectedCraftId = craftId;
        });
        context.events.emit('craft.selected', { craftId, unlocked: true });
      }),
      context.commands.handle('app.unlockCraft', ({ craftId }) => {
        if (context.snapshots.current.phase !== 'MENU') return;
        const spec = getCraftSpec(craftId);
        const save = context.session.getSaveData();
        const unlockedList = save.unlockedCrafts ?? ['hex-mk1f'];
        if (unlockedList.includes(craftId)) {
          context.commands.dispatch('app.selectCraft', { craftId });
          return;
        }
        if (save.credits < spec.unlockCost) return;
        const nextSave = context.session.updateSaveData((d) => {
          d.credits -= spec.unlockCost;
          const prev = d.unlockedCrafts ?? ['hex-mk1f'];
          d.unlockedCrafts = Array.from(new Set([...prev, craftId]));
          d.selectedCraftId = craftId;
        });
        context.snapshots.current.craftId = craftId;
        context.snapshots.current.ship.shield = spec.shieldCapacity;
        context.events.emit('craft.unlocked', { craftId, remainingCredits: nextSave.credits });
        context.events.emit('craft.selected', { craftId, unlocked: true });
      }),
      context.events.on('storage.loaded', (save) => {
        const cid: CraftId = save.selectedCraftId ?? 'hex-mk1f';
        const unlockedList = save.unlockedCrafts ?? ['hex-mk1f'];
        const resolvedId = unlockedList.includes(cid) ? cid : 'hex-mk1f';
        context.snapshots.current.craftId = resolvedId;
        context.snapshots.current.ship.shield = getCraftSpec(resolvedId).shieldCapacity;
      }),
    );
  }

  getTunedValues(): TunedPhysicsValues {
    const snap = this.ctx.snapshots.current;
    const spec = getCraftSpec(snap.craftId);
    const diff = DIFFICULTY_PROFILES[snap.difficulty];
    return {
      normalMaxSpeed: PHYSICS_CONFIG.normalMaxSpeed * spec.speedMult * diff.playerSpeedMult,
      boostMaxSpeed: PHYSICS_CONFIG.boostMaxSpeed * spec.speedMult * diff.playerSpeedMult,
      normalAcceleration: PHYSICS_CONFIG.normalAcceleration * spec.accelMult * diff.playerSpeedMult,
      boostAcceleration: PHYSICS_CONFIG.boostAcceleration * spec.accelMult * diff.playerSpeedMult,
      maxLateralSpeed: PHYSICS_CONFIG.maxLateralSpeed * Math.min(1.12, spec.steerMult),
      steeringResponse: PHYSICS_CONFIG.steeringResponse * spec.steerMult,
      shieldCapacity: spec.shieldCapacity,
    };
  }

  resetRun(): void {
    const spec = getCraftSpec(this.ctx.snapshots.current.craftId);
    this.ctx.snapshots.current.ship.shield = spec.shieldCapacity;
    this.ctx.snapshots.current.previousShip.shield = spec.shieldCapacity;
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }
}
