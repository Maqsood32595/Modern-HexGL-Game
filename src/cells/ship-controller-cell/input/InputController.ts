import type { InputFrame } from '../../../contracts/simulation';

export class InputController {
  private readonly keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchBoost = false;
  private touchBrake = false;
  private testSteerOverride: number | null = null;

  private cleanupFns: (() => void)[] = [];

  attachListeners(
    onPauseKey: () => void,
    onMuteKey: () => void,
    onRestartKey: () => void,
  ): void {
    if (typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.matches('input, select, textarea')) return;
      if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement) return;
      const code = e.code;
      if (code === 'Escape' || code === 'KeyP') {
        onPauseKey();
        return;
      }
      if (code === 'KeyM') {
        onMuteKey();
        return;
      }
      if (code === 'KeyR' || code === 'Enter') {
        onRestartKey();
      }
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      this.keys.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onBlur = () => {
      this.clearAll();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.cleanupFns.push(
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
    );
  }

  setTouchState(left: boolean, right: boolean, boost: boolean, brake: boolean): void {
    this.touchLeft = left;
    this.touchRight = right;
    this.touchBoost = boost;
    this.touchBrake = brake;
  }

  setTestInput(steer: number | null, boost = false): void {
    this.testSteerOverride = steer;
    this.touchBoost = boost;
  }

  clearAll(): void {
    this.keys.clear();
    this.touchLeft = false;
    this.touchRight = false;
    this.touchBoost = false;
    this.touchBrake = false;
  }

  sampleFrame(out: InputFrame): InputFrame {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchLeft;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchRight;
    const rawSteer = (right ? 1 : 0) - (left ? 1 : 0);
    out.steer = this.testSteerOverride !== null ? this.testSteerOverride : rawSteer;

    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake ? 1 : 0;
    // Arcade throttle is automatic.
    out.brake = brake;
    out.throttle = brake > 0 ? 0 : 1;
    out.boost = this.keys.has('Space') || this.touchBoost;
    return out;
  }

  dispose(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    this.clearAll();
  }
}
