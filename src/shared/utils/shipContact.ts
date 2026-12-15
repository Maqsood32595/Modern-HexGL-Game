import type { RaceSnapshot, RivalSnapshot } from '../../contracts/simulation';

// Loop only on regular tracks. Endless replaces the scene at the finish.
export function hullGap(snap: RaceSnapshot, rival: RivalSnapshot): number {
  const gap = rival.distance - snap.ship.distance;
  return snap.endless ? gap : gap - Math.round(gap / snap.trackLength) * snap.trackLength;
}

export function touching(snap: RaceSnapshot, rival: RivalSnapshot): boolean {
  return Math.abs(hullGap(snap, rival)) < 5.5 &&
    Math.abs(snap.ship.lateralOffset - rival.lateralOffset) < 3.6;
}
