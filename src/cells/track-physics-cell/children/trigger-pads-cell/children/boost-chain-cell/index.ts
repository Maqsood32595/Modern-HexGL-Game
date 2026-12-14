import type { SubCell, TypedEventBus } from '../../../../../../contracts/kernel';
import type { RaceSnapshot } from '../../../../../../contracts/simulation';
import type { BoostPadDef } from '../../../../spline/TrackSpline';
import manifest from './cell.manifest.json';

export interface BoostChainContext {
  readonly events: TypedEventBus;
}

export class BoostChainGrandchildCell implements SubCell<BoostChainContext> {
  readonly manifest = manifest;
  private ctx!: BoostChainContext;
  private lastBoostPadTimeSec = -99;

  init(context: BoostChainContext): void {
    this.ctx = context;
  }

  onHit(pad: BoostPadDef, snap: RaceSnapshot): void {
    const withinWindow = snap.elapsedTimeSec - this.lastBoostPadTimeSec <= 7.5 || snap.boostChain === 0;
    this.lastBoostPadTimeSec = snap.elapsedTimeSec;
    snap.boostChain = withinWindow ? snap.boostChain + 1 : 1;
    snap.score += 120 * snap.boostChain;
    this.ctx.events.emit('track.boostPad', {
      padId: pad.id,
      speedBoost: pad.speedBoost,
      reserveGain: pad.reserveGain,
      chain: snap.boostChain,
    });
  }

  resetRun(): void {
    this.lastBoostPadTimeSec = -99;
  }
}
