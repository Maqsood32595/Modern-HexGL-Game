import { compareEndless } from '../../../../shared/utils/endlessRanks';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { DodgeEntry, EndlessEntry } from '../../../../contracts/simulation';
import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import manifest from './cell.manifest.json';

export class EndlessRankingsCell implements SubCell {
  readonly manifest = manifest;
  private readonly off: (() => void)[] = [];

  init({snapshots, events, session}: CellContext): void {
    let current: EndlessEntry | undefined;
    let liveDodge: DodgeEntry | undefined;
    const record = () => {
      const snap = snapshots.current;
      const save = session.getSaveData();
      if (!snap.endless || !sliceEnabled(save.slices, 'endlessRanks')) return;
      if (snap.rules.dodgeMode) {
        // Store the peak in the existing save field so old records survive.
        // Recovering points or crossing a line cannot lower a run's best.
        const peak = Math.max(snap.dodgeScore, liveDodge?.dodges ?? 0);
        if (!peak || (peak === liveDodge?.dodges && snap.lap - 1 === liveDodge.circuits)) return;
        const next: DodgeEntry = {
          callsign: save.callsign ?? 'ACE-01', craftId: snap.craftId, dodges: peak, circuits: snap.lap - 1,
        };
        const rows = (save.dodgeRanks ?? []).filter(row => row !== liveDodge);
        rows.push(next);
        rows.sort((a,b) => b.dodges - a.dodges);
        if (rows.indexOf(next) >= 8) return;
        liveDodge = next;
        session.updateSaveData(d => { d.dodgeRanks = rows.slice(0,8); });
        events.emit('leaderboard.updated', {count: Math.min(8, rows.length)});
        return;
      }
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
      events.on('race.reset', () => { current = undefined; liveDodge = undefined; }),
      events.on('pickups.changed', () => { if (!snapshots.current.rules.dodgeMode) record(); }),
      events.on('traffic.dodged', record),
      events.on('endless.advanced', record),
    );
  }

  dispose(): void { for (const off of this.off.splice(0)) off(); }
}
