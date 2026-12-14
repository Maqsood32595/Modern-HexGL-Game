import { getCraftSpec } from '../../../../config/gameConfig';
import { getTrackConfig } from '../../../../config/trackLayoutConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { LeaderboardEntry } from '../../../../contracts/simulation';
import { formatRaceTime } from '../../../../shared/utils/poolAndTime';
import manifest from './cell.manifest.json';

export class LeaderboardRetentionChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private unsubs: (() => void)[] = [];

  init(context: CellContext): void {
    this.ctx = context;

    this.unsubs.push(
      context.commands.handle('app.setCallsign', ({ callsign }) => {
        const clean = callsign.trim().slice(0, 10).toUpperCase() || 'ACE-01';
        context.session.updateSaveData((d) => {
          d.callsign = clean;
        });
        context.events.emit('leaderboard.updated', {
          count: context.session.getSaveData().leaderboard?.length ?? 0,
        });
      }),
    );
  }

  recordFinish(elapsedTimeSec: number, bestLapSec: number | null): void {
    const snap = this.ctx.snapshots.current;
    const callsign = this.ctx.session.getSaveData().callsign ?? 'ACE-01';
    const entry: LeaderboardEntry = {
      callsign,
      trackId: snap.trackId,
      craftId: snap.craftId,
      difficulty: snap.difficulty,
      timeSec: elapsedTimeSec,
      bestLapSec,
      score: snap.score,
      dateMs: Date.now(),
    };
    const nextSave = this.ctx.session.updateSaveData((d) => {
      const old = d.leaderboard ?? [];
      const circuit = [...old.filter(e => e.trackId === entry.trackId), entry]
        .sort((a, b) => a.timeSec - b.timeSec)
        .slice(0, 8);
      d.leaderboard = [...circuit, ...old.filter(e => e.trackId !== entry.trackId)];
    });
    this.ctx.events.emit('leaderboard.updated', { count: nextSave.leaderboard?.length ?? 0 });
  }

  renderLeaderboard(listEl: HTMLElement): void {
    const save = this.ctx.session.getSaveData();
    const { trackId } = this.ctx.snapshots.current;
    const entries = (save.leaderboard ?? []).filter(e => e.trackId === trackId).slice(0, 8);
    if (entries.length === 0) {
      listEl.innerHTML = `<div class="lb-empty">NO COMPLETED RACES YET — FINISH 3 LAPS TO CLAIM #1</div>`;
      return;
    }
    listEl.innerHTML = entries
      .map((e, idx) => {
        const track = getTrackConfig(e.trackId);
        const craft = getCraftSpec(e.craftId);
        return `
          <div class="lb-row">
            <span class="lb-rank">#${idx + 1}</span>
            <span class="lb-pilot">${e.callsign.replace(/[^A-Z0-9 _-]/gi, '')}</span>
            <span class="lb-meta">${track.name} · ${craft.name} · ${e.difficulty.toUpperCase()}</span>
            <span class="lb-time">${formatRaceTime(e.timeSec)}</span>
          </div>
        `;
      })
      .join('');
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }
}
