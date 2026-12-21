import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import { GAMEPLAY_CONFIG } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { GamePhase } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

export class RaceDirectorCell implements SubCell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private readonly cleanup: (() => void)[] = [];
  private ticks = 0;
  private resumePhase: 'RACING' | 'COUNTDOWN' = 'RACING';

  init(ctx: CellContext): void {
    this.ctx = ctx;
    const { commands, events, snapshots } = ctx;
    const snap = snapshots.current;
    this.cleanup.push(
      commands.handle('app.startRace', ({ endless = false, dodge = false, career, solo = false }) => {
        if (snap.phase !== 'MENU') return;
        if (dodge && (!endless || !sliceEnabled(ctx.session.getSaveData().slices, 'dodge-traffic'))) return;
        if(solo && (endless||career!==undefined||!snap.rules.solo)) return;
        snap.solo=solo;
        const event=career===undefined?undefined:snap.rules.event?.(career,ctx.session.getSaveData(),snap.rules);
        if(career!==undefined && (!event||endless))return;
        if(event) commands.dispatch('app.selectTrack',{trackId:event.trackId});
        snap.career=career;
        snap.totalLaps=solo?1:event?.laps??GAMEPLAY_CONFIG.totalLaps;
        snap.endless = endless;
        snap.rules.dodgeMode = dodge;
        this.begin('menu');
      }),
      commands.handle('app.restartRace', () => {
        if (snap.phase !== 'MENU') this.begin('restart');
      }),
      commands.handle('app.returnToMenu', () => {
        snap.solo=false;
        snap.career=undefined;
        snap.totalLaps=GAMEPLAY_CONFIG.totalLaps;
        snap.endless = false;
        snap.rules.dodgeMode = false;
        this.transition('MENU');
        this.reset('menu');
      }),
      commands.handle('app.forcePhaseForTest', ({ phase, shield, elapsedTimeSec, lap }) => {
        if (shield !== undefined) snap.ship.shield = shield;
        if (elapsedTimeSec !== undefined) snap.elapsedTimeSec = elapsedTimeSec;
        if (lap !== undefined) snap.lap = lap;
        this.transition(phase);
        if (phase === 'CRASHED') {
          snap.crashReason = 'SHIELD_DEPLETED';
          events.emit('race.crashed', { reason: snap.crashReason, elapsedTimeSec: snap.elapsedTimeSec });
        } else if (phase === 'FINISHED') {
          events.emit('race.finished', { elapsedTimeSec: snap.elapsedTimeSec, bestLapSec: snap.bestLapSec, creditsEarned: snap.creditsEarned });
        }
      }),
      events.on('race.finished', () => this.transition('RESULTS')),
      events.on('race.crashed', () => this.transition('CRASHED')),
      events.on('pause.changed', ({ paused }) => {
        if (paused && (snap.phase === 'RACING' || snap.phase === 'COUNTDOWN')) {
          this.resumePhase = snap.phase;
          this.transition('PAUSED');
        } else if (!paused && snap.phase === 'PAUSED') {
          this.transition(this.resumePhase);
        }
      }),
    );
  }

  private transition(to: GamePhase): void {
    const snap = this.ctx.snapshots.current;
    const from = snap.phase;
    if (from === to) return;
    snap.phase = to;
    this.ctx.events.emit('phase.changed', { from, to });
  }

  private reset(reason: 'menu' | 'restart'): void {
    this.ctx.pause.clearReason('USER');
    this.ctx.resources.clearRaceScope();
    this.ctx.snapshots.resetRaceState();
    const s=this.ctx.snapshots.current,d=this.ctx.session.getSaveData();
    s.bestLapSec=s.solo||s.career!==undefined?null:d.bestLapSec;
    s.bestRaceSec=s.solo||s.career!==undefined?null:d.bestRaceSec;
    this.ctx.events.emit('race.reset', { reason });
  }

  private begin(reason: 'menu' | 'restart'): void {
    this.reset(reason);
    this.ticks = GAMEPLAY_CONFIG.countdownSeconds * this.ctx.fixedStepHz;
    this.resumePhase = 'COUNTDOWN';
    this.transition(this.ctx.pause.isPaused() ? 'PAUSED' : 'COUNTDOWN');
    this.announce(GAMEPLAY_CONFIG.countdownSeconds);
  }

  private announce(remaining: number): void {
    this.ctx.snapshots.current.countdownValue = remaining;
    this.ctx.events.emit('countdown.tick', { remaining, label: remaining ? String(remaining) : 'GO!' });
  }

  // Called at the end of the fixed simulation step so the first racing step starts at t=0.
  tick(): void {
    if (this.ctx.snapshots.current.phase !== 'COUNTDOWN' || this.ticks <= 0) return;
    this.ticks--;
    if (this.ticks % this.ctx.fixedStepHz !== 0) return;
    this.announce(this.ticks / this.ctx.fixedStepHz);
    if (this.ticks > 0) return;
    const fullBoostGranted = this.ctx.session.getSaveData().pendingFullBoost;
    if (fullBoostGranted) this.ctx.session.updateSaveData(d => { d.pendingFullBoost = false; });
    this.transition('RACING');
    this.ctx.events.emit('race.started', { fullBoostGranted });
  }

  resumeAfterRepair(): void {
    this.resumePhase = 'RACING';
    this.transition(this.ctx.pause.isPaused() ? 'PAUSED' : 'RACING');
  }

  dispose(): void {
    for (const off of this.cleanup.splice(0)) off();
  }
}
