import type { CellContext, SubCell } from '../../../../contracts/kernel';
import manifest from './cell.manifest.json';

export class PickupCounterCell implements SubCell {
  readonly manifest = manifest;
  private readonly seen = new Set<string>();
  private readonly off: (() => void)[] = [];

  init({snapshots, events}: CellContext): void {
    const snap = snapshots.current;
    const counts = snap.pickups;
    const resetLap = () => {
      this.seen.clear();
      counts.speed = counts.health = 0;
    };
    const collect = (kind: 'speed' | 'health', padId: string) => {
      if (snap.phase !== 'RACING' || this.seen.has(padId)) return;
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
      }),
      events.on('lap.completed', ({lap, totalLaps}) => {
        if (lap < totalLaps) resetLap();
      }),
      events.on('track.boostPad', ({padId}) => collect('speed', padId)),
      events.on('track.repairPad', ({padId}) => collect('health', padId)),
    );
  }

  dispose(): void {
    this.seen.clear();
    for (const off of this.off.splice(0)) off();
  }
}
