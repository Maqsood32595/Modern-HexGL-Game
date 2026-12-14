import type { PauseService, TypedEventBus } from '../contracts/kernel';
import type { PauseReason } from '../contracts/simulation';

export class PauseCoordinator implements PauseService {
  private readonly activeReasons = new Set<PauseReason>();

  constructor(private readonly events: TypedEventBus) {}

  isPaused(): boolean {
    return this.activeReasons.size > 0;
  }

  getReasons(): readonly PauseReason[] {
    return Array.from(this.activeReasons);
  }

  setReason(reason: PauseReason, active: boolean): boolean {
    const wasPaused = this.activeReasons.size > 0;
    const changed = active ? !this.activeReasons.has(reason) : this.activeReasons.has(reason);
    if (!changed) return wasPaused;

    if (active) this.activeReasons.add(reason);
    else this.activeReasons.delete(reason);

    const isNowPaused = this.activeReasons.size > 0;
    if (wasPaused !== isNowPaused || changed) {
      this.events.emit('pause.changed', {
        paused: isNowPaused,
        reasons: this.getReasons(),
      });
    }
    return isNowPaused;
  }

  clearReason(reason: PauseReason): boolean {
    return this.setReason(reason, false);
  }

  reset(): void {
    const had = this.activeReasons.size > 0;
    this.activeReasons.clear();
    if (had) {
      this.events.emit('pause.changed', { paused: false, reasons: [] });
    }
  }
}
