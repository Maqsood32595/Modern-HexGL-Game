import { DIFFICULTY_PROFILES } from '../../../../config/gameConfig';
import type { SubCell } from '../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

const RIVAL_BASE_SPEEDS = [97, 94, 91] as const;

export class DifficultyRivalsChildCell implements SubCell {
  readonly manifest = manifest;

  stepRivals(snap: RaceSnapshot, halfWidth: number, dt: number): number {
    const mult = DIFFICULTY_PROFILES[snap.difficulty].rivalSpeedMult;
    let aheadCount = 0;

    for (let i = 0; i < snap.rivals.length; i++) {
      const r = snap.rivals[i]!;
      const base = (RIVAL_BASE_SPEEDS[i] ?? 92) * mult;
      const gap = snap.ship.distance - r.distance;
      const rubberBand = Math.max(-9, Math.min(16, gap * 0.14));
      const targetSpd = base + rubberBand;
      const cap = 128 * mult;
      r.speed = Math.min(cap, r.speed + (targetSpd - r.speed) * Math.min(1, dt * 2.5));
      r.distance += r.speed * dt;
      const desiredLane =
        Math.sin(snap.elapsedTimeSec * (0.55 + i * 0.18) + i * 2.1) * (halfWidth * 0.45);
      const laneDelta = desiredLane - r.lateralOffset;
      r.lateralOffset += laneDelta * Math.min(1, dt * 1.8);
      r.bank = Math.max(-0.38, Math.min(0.38, -laneDelta * 0.08));
      if (r.distance > snap.ship.distance) aheadCount++;
    }

    return 1 + aheadCount;
  }
}
