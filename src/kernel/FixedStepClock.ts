import { PHYSICS_CONFIG } from '../config/gameConfig';

export class FixedStepClock {
  readonly fixedDt: number;
  private accumulator = 0;
  private lastTimestampMs: number | null = null;

  constructor(
    readonly fixedHz: number = PHYSICS_CONFIG.fixedStepHz,
    private readonly maxSubSteps: number = PHYSICS_CONFIG.maxSubSteps,
    private readonly maxFrameDeltaMs: number = PHYSICS_CONFIG.maxFrameDeltaMs,
  ) {
    this.fixedDt = 1 / fixedHz;
  }

  reset(): void {
    this.accumulator = 0;
    this.lastTimestampMs = null;
  }

  advance(timestampMs: number, paused: boolean, onStep: (dt: number) => void): { frameDt: number; steps: number; alpha: number } {
    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = timestampMs;
      return { frameDt: 0, steps: 0, alpha: 0 };
    }

    const rawDeltaMs = Math.max(0, Math.min(this.maxFrameDeltaMs, timestampMs - this.lastTimestampMs));
    this.lastTimestampMs = timestampMs;

    if (paused) {
      return { frameDt: 0, steps: 0, alpha: this.accumulator / this.fixedDt };
    }

    const frameDt = rawDeltaMs / 1000;
    this.accumulator += frameDt;

    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSubSteps) {
      onStep(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps++;
    }

    if (steps === this.maxSubSteps) {
      this.accumulator = Math.min(this.accumulator, this.fixedDt);
    }

    return {
      frameDt,
      steps,
      alpha: this.accumulator / this.fixedDt,
    };
  }
}
