import { TRACK_CATALOG } from '../../../../config/trackLayoutConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { TrackId } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

export class EndlessLoopCell implements SubCell {
  readonly manifest = manifest;
  private ctx!: CellContext;

  init(ctx: CellContext): void { this.ctx = ctx; }

  // Rebase both motion samples onto the new spline. Preserve the fractional
  // distance past the line, speed, steering, reserves, shield and run time.
  crossLine(load: (id: TrackId) => void): void {
    const snap = this.ctx.snapshots.current;
    const index = TRACK_CATALOG.findIndex(track => track.id === snap.trackId);
    const next = TRACK_CATALOG[(index + 1) % TRACK_CATALOG.length]!;
    snap.ship.distance %= snap.trackLength;
    snap.previousShip.distance = snap.ship.distance;
    snap.lastLapTimeSec = snap.currentLapTimeSec;
    snap.currentLapTimeSec = 0;
    snap.lap++;
    snap.wallContact = false;
    snap.collisionImpulse = 0;
    load(next.id);
    this.ctx.events.emit('endless.advanced', { trackId: next.id, completed: snap.lap - 1 });
  }
}
