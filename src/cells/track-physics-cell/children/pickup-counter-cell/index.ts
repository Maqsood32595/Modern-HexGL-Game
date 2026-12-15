import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../contracts/simulation';
import { circuitPads } from '../../../../shared/pickups';
import type { BoostPadDef, RepairPadDef } from '../../spline/TrackSpline';
import manifest from './cell.manifest.json';

export class PickupCounterCell implements SubCell {
  readonly manifest = manifest;
  private readonly seen = new Set<string>();
  private nextSpeed = 0;
  private nextHealth = 0;
  private readonly off: (() => void)[] = [];

  init({snapshots, events}: CellContext): void {
    const snap = snapshots.current;
    const counts = snap.pickups;
    const resetLap = () => {
      this.seen.clear();
      this.nextSpeed = this.nextHealth = 0;
      counts.speed = counts.health = 0;
    };
    const collect = (kind: 'speed' | 'health', padId: string) => {
      if (snap.phase !== 'RACING' || this.seen.has(padId)) return;
      if (!snap.endless && !circuitPads(snap.trackId).some(pad => pad.id === padId && pad.kind === kind)) return;
      this.seen.add(padId);
      counts[kind]++;
      if (kind === 'speed') counts.totalSpeed++;
      else counts.totalHealth++;
      events.emit('pickups.changed', { kind, padId });
    };
    this.off.push(
      events.on('track.ready', ({boostPads, repairPads}) => {
        counts.speedPads = boostPads;
        counts.healthPads = repairPads;
        resetLap();
      }),
      events.on('race.reset', () => {
        resetLap();
        counts.totalSpeed = counts.totalHealth = 0;
        counts.missedSpeed = counts.missedHealth = 0;
        counts.completedLaps.length = 0;
      }),
      events.on('lap.completed', ({lap, totalLaps}) => {
        if (snap.endless) return;
        counts.completedLaps.push({speed:counts.speed, health:counts.health});
        if (lap < totalLaps) resetLap();
      }),
      events.on('track.boostPad', ({padId}) => collect('speed', padId)),
      events.on('track.repairPad', ({padId}) => collect('health', padId)),
    );
  }

  // Called after swept hit detection. A pad stays available through its far
  // edge, including a tick where the ship reaches that edge from another lane.
  recordPassed(snap:RaceSnapshot, speed:readonly BoostPadDef[], health:readonly RepairPadDef[]): void {
    if (snap.endless) return;
    const distance = snap.ship.distance - (snap.lap - 1)*snap.trackLength;
    while (this.nextSpeed < speed.length) {
      const pad = speed[this.nextSpeed]!;
      if (distance <= pad.distance + pad.halfLength) break;
      this.nextSpeed++;
      if (!this.seen.has(pad.id)) {
        this.seen.add(pad.id);
        snap.pickups.missedSpeed++;
      }
    }
    while (this.nextHealth < health.length) {
      const pad = health[this.nextHealth]!;
      if (distance <= pad.distance + pad.halfLength) break;
      this.nextHealth++;
      if (!this.seen.has(pad.id)) {
        this.seen.add(pad.id);
        snap.pickups.missedHealth++;
      }
    }
  }

  dispose(): void {
    this.seen.clear();
    for (const off of this.off.splice(0)) off();
  }
}
