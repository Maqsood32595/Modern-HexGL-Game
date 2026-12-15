import { compareEndless } from '../../../../shared/utils/endlessRanks';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { EndlessEntry } from '../../../../contracts/simulation';
import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import manifest from './cell.manifest.json';

export class EndlessRankingsCell implements SubCell {
  readonly manifest = manifest;
  private readonly off: (() => void)[] = [];

  init({snapshots, events, session}: CellContext): void {
    let current: EndlessEntry | undefined;
    const record = () => {
      const snap = snapshots.current;
      const save = session.getSaveData();
      if (!snap.endless || !sliceEnabled(save.slices, 'endlessRanks')) return;
      const {totalSpeed: speed, totalHealth: health} = snap.pickups;
      if (speed + health === 0) return;
      const next: EndlessEntry = {
        callsign: save.callsign ?? 'ACE-01', craftId: snap.craftId, speed, health, circuits: snap.lap - 1,
      };
      // Replace the live row by identity, preserving tied attempts.
      const rows = (save.endlessRanks ?? []).filter(row => row !== current);
      rows.push(next);
      rows.sort(compareEndless);
      current = next;
      if (rows.indexOf(next) >= 8) return;
      session.updateSaveData(d => { d.endlessRanks = rows.slice(0, 8); });
      events.emit('leaderboard.updated', {count: Math.min(8, rows.length)});
    };
    this.off.push(
      events.on('race.reset', () => { current = undefined; }),
      events.on('pickups.changed', record),
      events.on('endless.advanced', record),
    );
  }

  dispose(): void { for (const off of this.off.splice(0)) off(); }
}
