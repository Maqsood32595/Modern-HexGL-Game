import { DIFFICULTY_PROFILES, raceSpec } from '../../../../config/gameConfig';
import type { SubCell } from '../../../../contracts/kernel';
import type { RaceSnapshot, TrackSample } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

// Pace, preferred line and braking influence differ even on the same bend.
const PILOTS = [
  { pace: 101, lane: -4.6, braking: 7, apex: 3.2 },
  { pace: 98, lane: 4.6, braking: 12, apex: 4.8 },
  { pace: 96, lane: 0, braking: 5, apex: 2.1 },
] as const;

export class DifficultyRivalsChildCell implements SubCell {
  readonly manifest = manifest;

  stepRivals(snap: RaceSnapshot, sample: (distance: number) => TrackSample, dt: number): number {
    const mult = DIFFICULTY_PROFILES[snap.difficulty].rivalSpeedMult;
    const tier = snap.difficulty === 'normal' ? 0 : snap.difficulty === 'hard' ? 1 : 2;
    const pace = snap.rules.competitive
      ? (1.03 + tier * .055) * (1 + (raceSpec(snap).speedMult - 1) * .8) : 1;
    const launch = snap.rules.competitive ? 32 + tier * 5 : 29;
    let aheadCount = 0;

    for (let i = 0; i < snap.rivals.length; i++) {
      const r = snap.rivals[i]!;
      const pilot = PILOTS[i % PILOTS.length]!;
      const ahead = sample(r.distance + r.speed * 0.42);
      const turn = Math.max(-1, Math.min(1, ahead.curvature * 100));
      const gap = snap.ship.distance - r.distance;
      const target = (pilot.pace - pilot.braking * Math.abs(turn)) * mult * pace;
      // Smooth throttle instead of teleporting off the grid. Faster pilots use
      // short bursts on open straights, with a different cadence per pilot.
      const burst = Math.abs(turn) < 0.43 && (snap.elapsedTimeSec + 3 * i) % 9 < 1.5;
      const delta = target + (burst ? 17 : 0) - r.speed;
      r.speed += Math.max(-44, Math.min(launch + i, delta * 2.5)) * dt;
      let lane = pilot.lane + pilot.apex * turn;
      if (Math.abs(gap) < (snap.rules.shipContact ? 9 : 24) && Math.abs(lane - snap.ship.lateralOffset) < 5) {
        lane = snap.ship.lateralOffset + (snap.ship.lateralOffset > 0 ? -5.4 : 5.4);
      }
      for (const other of snap.rivals) {
        if (other === r || Math.abs(r.distance - other.distance) > 14) continue;
        if (Math.abs(lane - other.lateralOffset) < 4.8) {
          lane = other.lateralOffset + (r.lateralOffset < other.lateralOffset ? -5 : 5);
        }
      }
      const limit = ahead.halfWidth - 2.6;
      const desired = Math.max(-limit, Math.min(limit, lane));
      const velocity = Math.max(-10, Math.min(10, (desired - r.lateralOffset) * 3.2));
      r.lateralOffset += velocity * dt;
      r.bank += (velocity * 0.036 - r.bank) * Math.min(1, 9 * dt);
      r.distance += r.speed * dt;
      // Protect the pilot's path even when they steer across a passing
      // rival. Widen the exclusion zone gradually as the hulls approach.
      const clearance = 4.65 * Math.max(0, Math.min(1, (14 - Math.abs(snap.ship.distance - r.distance)) / 9));
      const offset = r.lateralOffset - snap.ship.lateralOffset;
      if (!snap.rules.shipContact && Math.abs(offset) < clearance) {
        let side = offset < 0 ? -1 : 1;
        if (Math.abs(snap.ship.lateralOffset + side * clearance) > limit) side *= -1;
        r.lateralOffset = snap.ship.lateralOffset + side * clearance;
      }
      if (r.distance > snap.ship.distance) aheadCount++;
    }

    return 1 + aheadCount;
  }
}
