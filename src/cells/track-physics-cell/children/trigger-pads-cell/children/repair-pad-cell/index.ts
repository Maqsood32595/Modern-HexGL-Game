import { raceSpec } from '../../../../../../config/gameConfig';
import type { SubCell, TypedEventBus } from '../../../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../../../contracts/simulation';
import type { RepairPadDef } from '../../../../spline/TrackSpline';
import manifest from './cell.manifest.json';

export interface RepairPadContext {
  readonly events: TypedEventBus;
}

export class RepairPadGrandchildCell implements SubCell<RepairPadContext> {
  readonly manifest = manifest;
  private ctx!: RepairPadContext;

  init(context: RepairPadContext): void {
    this.ctx = context;
  }

  onHit(pad: RepairPadDef, snap: RaceSnapshot): void {
    const maxShield = raceSpec(snap).shieldCapacity;
    const prev = snap.ship.shield;
    if (snap.rules.padRepair) snap.ship.shield = Math.min(maxShield, prev + pad.shieldGain+(snap.rules.parts[7]??0)*3);
    const delta = snap.ship.shield - prev;
    snap.score += 180;
    if (delta > 0) {
      this.ctx.events.emit('shield.changed', { shield: snap.ship.shield, delta });
    }
    this.ctx.events.emit('track.repairPad', {
      padId: pad.id,
      shieldGain: delta,
    });
  }
}
