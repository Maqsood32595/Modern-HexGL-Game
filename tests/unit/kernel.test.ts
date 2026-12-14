import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/kernel/EventBus';
import { FixedStepClock } from '../../src/kernel/FixedStepClock';
import { PauseCoordinator } from '../../src/kernel/PauseCoordinator';

describe('Fractal Kernel primitives', () => {
  it('maintains independent pause reasons so clearing ADVERTISEMENT keeps USER pause', () => {
    const events = new EventBus();
    const pause = new PauseCoordinator(events);

    pause.setReason('USER', true);
    pause.setReason('ADVERTISEMENT', true);
    expect(pause.isPaused()).toBe(true);
    expect(pause.getReasons()).toEqual(['USER', 'ADVERTISEMENT']);

    pause.setReason('ADVERTISEMENT', false);
    expect(pause.isPaused()).toBe(true);
    expect(pause.getReasons()).toEqual(['USER']);

    pause.setReason('USER', false);
    expect(pause.isPaused()).toBe(false);
  });

  it('caps large frame deltas and suspends steps cleanly while paused', () => {
    const clock = new FixedStepClock(120, 8, 100);
    let steps = 0;

    clock.advance(0, false, () => {
      steps++;
    });
    expect(steps).toBe(0);

    // 500ms spike gets clamped to 100ms (12 steps max -> capped by maxSubSteps=8)
    const r = clock.advance(500, false, () => {
      steps++;
    });
    expect(r.steps).toBe(8);
    expect(steps).toBe(8);

    // Paused ticks perform zero physics steps
    const pausedRes = clock.advance(550, true, () => {
      steps++;
    });
    expect(pausedRes.steps).toBe(0);
    expect(steps).toBe(8);
  });
});
