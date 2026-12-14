import { GAMEPLAY_CONFIG } from '../../../config/gameConfig';
import type { BoostPadDef, RepairPadDef } from '../spline/TrackSpline';

export interface ProgressionOutcome {
  checkpointHit: number | null;
  lapCompleted: { lap: number; lapTimeSec: number; cleanLap: boolean } | null;
  raceFinished: boolean;
  boostPadsHit: BoostPadDef[];
  repairPadsHit: RepairPadDef[];
}

export class RaceProgression {
  private nextCheckpointIndex = 1;
  private lapDamageTaken = false;
  private readonly padCooldowns = new Map<string, number>();

  constructor(
    private readonly trackLength: number,
    private readonly checkpointsCount: number,
    private readonly boostPads: readonly BoostPadDef[],
    private readonly repairPads: readonly RepairPadDef[] = [],
  ) {}

  reset(): void {
    this.nextCheckpointIndex = 1;
    this.lapDamageTaken = false;
    this.padCooldowns.clear();
  }

  markDamageTaken(): void {
    this.lapDamageTaken = true;
  }

  /**
   * Sweeps [prevDistance -> nextDistance] modulo trackLength so high boost speeds
   * cannot skip checkpoints, laps, boost pads, or repair pads.
   */
  update(
    prevDistance: number,
    nextDistance: number,
    lateralOffset: number,
    dt: number,
    currentLap: number,
    totalLaps: number = GAMEPLAY_CONFIG.totalLaps,
  ): ProgressionOutcome {
    for (const [id, cd] of this.padCooldowns) {
      if (cd - dt <= 0) this.padCooldowns.delete(id);
      else this.padCooldowns.set(id, cd - dt);
    }

    const outcome: ProgressionOutcome = {
      checkpointHit: null,
      lapCompleted: null,
      raceFinished: false,
      boostPadsHit: [],
      repairPadsHit: [],
    };

    const prevWrapped = ((prevDistance % this.trackLength) + this.trackLength) % this.trackLength;
    const nextWrapped = ((nextDistance % this.trackLength) + this.trackLength) % this.trackLength;
    const wrappedLapBoundary = nextDistance - prevDistance >= 0 && nextWrapped < prevWrapped;

    for (const pad of this.boostPads) {
      if (this.padCooldowns.has(pad.id)) continue;
      if (Math.abs(lateralOffset - pad.lateralOffset) > pad.halfWidth) continue;
      if (this.intervalContains(prevWrapped, nextWrapped, pad.distance, pad.halfLength)) {
        this.padCooldowns.set(pad.id, 0.55);
        outcome.boostPadsHit.push(pad);
      }
    }

    for (const pad of this.repairPads) {
      if (this.padCooldowns.has(pad.id)) continue;
      if (Math.abs(lateralOffset - pad.lateralOffset) > pad.halfWidth) continue;
      if (this.intervalContains(prevWrapped, nextWrapped, pad.distance, pad.halfLength)) {
        this.padCooldowns.set(pad.id, 1.4);
        outcome.repairPadsHit.push(pad);
      }
    }

    if (this.nextCheckpointIndex > 0 && this.nextCheckpointIndex < this.checkpointsCount) {
      const targetS = (this.nextCheckpointIndex / this.checkpointsCount) * this.trackLength;
      if (this.intervalContains(prevWrapped, nextWrapped, targetS, 12)) {
        outcome.checkpointHit = this.nextCheckpointIndex;
        this.nextCheckpointIndex++;
        if (this.nextCheckpointIndex >= this.checkpointsCount) {
          this.nextCheckpointIndex = 0;
        }
      }
    } else if (this.nextCheckpointIndex === 0 && wrappedLapBoundary) {
      outcome.lapCompleted = {
        lap: currentLap,
        lapTimeSec: 0,
        cleanLap: !this.lapDamageTaken,
      };
      this.lapDamageTaken = false;
      this.nextCheckpointIndex = 1;
      if (currentLap >= totalLaps) {
        outcome.raceFinished = true;
      }
    }

    return outcome;
  }

  private intervalContains(start: number, end: number, target: number, padHalfLen: number): boolean {
    const tMin = ((target - padHalfLen) % this.trackLength + this.trackLength) % this.trackLength;
    const tMax = (target + padHalfLen) % this.trackLength;

    const pointIn = (p: number) => {
      if (start <= end) return p >= start && p <= end;
      return p >= start || p <= end;
    };
    return pointIn(target) || pointIn(tMin) || pointIn(tMax);
  }
}
