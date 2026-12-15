import { raceSpec, PHYSICS_CONFIG } from '../../config/gameConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import { ChildKernel } from '../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { DynamicSfxChildCell } from './children/dynamic-sfx-cell';
import { MusicDirectorChildCell } from './children/music-director-cell';
import { MasterMixer } from './engine/AudioEngineCore';

export class AudioSynthCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private audioCtx: AudioContext | null = null;
  private mixer: MasterMixer | null = null;

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly musicDirector = new MusicDirectorChildCell();
  private readonly sfxBank = new DynamicSfxChildCell();

  private unlocked = false;
  private unsubs: (() => void)[] = [];
  private gestureCleanup: (() => void)[] = [];

  create(): void {
    this.childKernel.register(this.musicDirector);
    this.childKernel.register(this.sfxBank);
    this.childKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    await this.childKernel.initAll(context);

    if (typeof window !== 'undefined') {
      const onGesture = () => {
        void this.unlockFromGesture();
      };
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture, { passive: true });
      this.gestureCleanup.push(
        () => window.removeEventListener('pointerdown', onGesture),
        () => window.removeEventListener('keydown', onGesture),
      );
    }

    this.unsubs.push(
      context.events.on('audio.settingsChanged', () => this.syncVolumeAndState()),
      context.events.on('pause.changed', ({ paused }) => {
        if (!this.audioCtx) return;
        if (paused) {
          this.sfxBank.updateEngine(false, 0, false);
          this.musicDirector.stop();
          void this.setPlayback(this.audioCtx, false);
          this.ctx.events.emit('audio.stateChanged', { active: false });
        } else if (this.unlocked) {
          void this.setPlayback(this.audioCtx, true).then(active => {
            if (!active) return;
            this.musicDirector.start();
            this.syncVolumeAndState();
            this.ctx.events.emit('audio.stateChanged', { active: true });
          });
        }
      }),
      context.events.on('countdown.tick', ({ remaining }) => {
        this.sfxBank.playCountdownChime(remaining === 0);
      }),
      context.events.on('race.reset', () => {
        this.childKernel.resetAllRuns();
      }),
      context.events.on('boost.started', () => this.sfxBank.playBoostWhoosh()),
      context.events.on('track.repairPad', () => this.sfxBank.playRepairChime()),
      context.events.on('ship.contact', ({ impulse }) => this.sfxBank.playImpact(impulse)),
      context.events.on('collision.started', ({ impulse }) => this.sfxBank.playImpact(impulse)),
      context.events.on('lap.completed', () => this.sfxBank.playLapChime()),
      context.events.on('race.finished', () => this.sfxBank.playFinishChime()),
      context.events.on('race.crashed', () => this.sfxBank.playExplosion()),
      context.events.on('ship.nearMiss', () => this.sfxBank.playNearMissPing()),
    );
  }

  // Chrome may reject a pending resume if a reload closes the context first.
  // Only the currently attached context can reactivate the music director.
  private async setPlayback(audio: AudioContext, active: boolean): Promise<boolean> {
    try {
      if (active) await audio.resume();
      else await audio.suspend();
    } catch (error) {
      if (this.audioCtx === audio && audio.state !== 'closed') {
        this.ctx.events.emit('audio.unavailable', { reason: String(error) });
      }
      return false;
    }
    return active && this.audioCtx === audio && audio.state === 'running' && !this.ctx.pause.isPaused();
  }

  private async unlockFromGesture(): Promise<void> {
    const AudioCtor =
      typeof window !== 'undefined'
        ? (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (!AudioCtor) {
      this.ctx.events.emit('audio.unavailable', { reason: 'AudioContext unavailable' });
      return;
    }

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtor();
      this.mixer = new MasterMixer(this.audioCtx);
      this.musicDirector.attachMixer(this.mixer);
      this.sfxBank.attachMixer(this.mixer);
    }

    if (this.ctx.pause.isPaused() || this.audioCtx.state === 'closed') return;
    if (this.audioCtx.state === 'suspended' && !await this.setPlayback(this.audioCtx, true)) return;

    if (!this.unlocked) {
      this.unlocked = true;
      this.musicDirector.start();
      this.syncVolumeAndState();
      this.ctx.events.emit('audio.unlocked', {});
      this.ctx.events.emit('audio.stateChanged', { active: true });
    }
  }

  private syncVolumeAndState(): void {
    if (!this.mixer || !this.audioCtx) return;
    const settings = this.ctx.session.getSaveData().settings;
    const effectiveMuted = settings.muted || settings.portalMuted || this.ctx.pause.isPaused();
    this.mixer.applyVolumes(settings.musicVolume, settings.sfxVolume, effectiveMuted, this.audioCtx.currentTime);
  }

  runStage(stage: string): void {
    if (stage !== 'audioParameters') return;
    const snap = this.ctx.snapshots.current;
    const speedRatio = snap.ship.speed / PHYSICS_CONFIG.normalMaxSpeed;
    const shieldRatio = snap.ship.shield / raceSpec(snap).shieldCapacity;

    const stats = this.musicDirector.updateDynamics({
      phase: snap.phase,
      speedRatio,
      boosting: snap.ship.boosting,
      shieldRatio,
    });
    if (stats) {
      this.ctx.diagnostics.updateAudioStats(stats.activeVoices, stats.transports);
    }

    const settings = this.ctx.session.getSaveData().settings;
    const engineActive =
      this.unlocked &&
      snap.phase === 'RACING' &&
      !this.ctx.pause.isPaused() &&
      !settings.muted &&
      !settings.portalMuted;
    this.sfxBank.updateEngine(engineActive, speedRatio, snap.ship.boosting, snap.ship.drifting, snap.ship.drafting);
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    for (const fn of this.gestureCleanup) fn();
    this.unsubs = [];
    this.gestureCleanup = [];
    this.childKernel.disposeAll();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
