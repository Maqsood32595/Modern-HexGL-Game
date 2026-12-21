import { FeatureHost } from './FeatureHost';
import { sanitizeSlices, setupDefaults, switchIds } from './SliceSwitches';
import { PHYSICS_CONFIG } from '../config/gameConfig';
import type { Cell, CellContext } from '../contracts/kernel';
import type { GamePhase } from '../contracts/simulation';
import { CellRegistry } from './CellRegistry';
import { CommandBus, EventBus } from './EventBus';
import { FixedStepClock } from './FixedStepClock';
import { KernelDiagnostics } from './KernelDiagnostics';
import { PauseCoordinator } from './PauseCoordinator';
import { ResourceScope } from './ResourceScope';
import { SessionStore } from './SessionStore';
import { SnapshotBuffer } from './SnapshotBuffer';

export interface PipelineStageDef {
  readonly stage: string;
  readonly cell: string;
}

export interface KernelManifestConfig {
  readonly fixedStepHz: number;
  readonly maxSubSteps: number;
  readonly maxFrameDeltaMs: number;
  readonly simulation: readonly PipelineStageDef[];
  readonly presentation: readonly PipelineStageDef[];
}

export class FractalKernel {
  readonly events = new EventBus();
  readonly commands = new CommandBus();
  readonly snapshots = new SnapshotBuffer();
  readonly session = new SessionStore(this.events);
  readonly pause = new PauseCoordinator(this.events);
  readonly resources = new ResourceScope();
  readonly diagnostics = new KernelDiagnostics();
  readonly registry = new CellRegistry();
  readonly clock: FixedStepClock;

  private readonly simulationStages: readonly PipelineStageDef[];
  private readonly presentationStages: readonly PipelineStageDef[];
  private readonly features = new FeatureHost();
  private readonly context: CellContext;

  private rafId: number | null = null;
  private disposed = false;
  private fpsSamples = 0;
  private fpsAccumulator = 0;

  constructor(
    manifest: KernelManifestConfig,
    rootElement: HTMLElement,
    canvasElement: HTMLCanvasElement,
  ) {
    this.clock = new FixedStepClock(
      manifest.fixedStepHz || PHYSICS_CONFIG.fixedStepHz,
      manifest.maxSubSteps || PHYSICS_CONFIG.maxSubSteps,
      manifest.maxFrameDeltaMs || PHYSICS_CONFIG.maxFrameDeltaMs,
    );
    this.simulationStages = manifest.simulation;
    this.presentationStages = manifest.presentation;

    this.context = {
      featureScene: this.features,
      events: this.events,
      commands: this.commands,
      snapshots: this.snapshots,
      session: this.session,
      pause: this.pause,
      resources: this.resources,
      diagnostics: this.diagnostics,
      fixedStepHz: this.clock.fixedHz,
      rootElement,
      canvasElement,
    };

    this.installKernelListeners();
  }

  registerCell(cell: Cell): void {
    this.registry.register(cell);
  }

  setPhase(next: GamePhase): void {
    const prev = this.snapshots.current.phase;
    if (prev === next) return;
    this.snapshots.current.phase = next;
    this.events.emit('phase.changed', { from: prev, to: next });
  }

  async boot(): Promise<void> {
    this.setPhase('LOADING');
    this.registry.createAll();
    await this.registry.initAll(this.context);
    await this.registry.startAll();
    this.features.start(this.context);
    this.snapshots.resetRaceState();
    this.setPhase('MENU');
    this.events.emit('application.ready', { timestamp: Date.now() });
    this.startLoop();
  }

  /** Step simulation deterministically without waiting on browser rAF (great for Vitest/PIET). */
  stepSimulation(dt = this.clock.fixedDt): void {
    if (this.pause.isPaused()) return;
    this.snapshots.capturePreviousShip();
    for (const s of this.simulationStages) {
      if (s.stage === 'progress' && this.snapshots.current.phase === 'RACING') this.features.step(dt);
      this.registry.get(s.cell).runStage?.(s.stage, dt, 1);
    }
    if (this.snapshots.current.phase === 'RACING') this.features.afterStep(dt);
    else if (this.snapshots.current.phase === 'RESULTS') this.features.resultsStep(dt);
  }

  resetRun(reason: 'menu' | 'restart'): void {
    this.resources.clearRaceScope();
    this.pause.reset();
    this.clock.reset();
    this.snapshots.resetRaceState();
    this.registry.resetAllRuns();
    this.events.emit('race.reset', { reason });
  }

  private installKernelListeners(): void {
    this.events.on('pause.changed', ({ paused, reasons }) => {
      this.snapshots.current.pausedReasons = reasons;
      if (paused) {
        this.registry.pauseAll();
      } else {
        this.clock.reset();
        this.registry.resumeAll();
      }
    });

    this.commands.handle('app.setPauseReason', ({ reason, active }) => {
      const phase = this.snapshots.current.phase;
      if (reason === 'USER' && phase !== 'RACING' && phase !== 'PAUSED' && phase !== 'COUNTDOWN') {
        return;
      }
      this.pause.setReason(reason, active);
    });

    this.commands.handle('app.togglePause', ({ reason = 'USER' }) => {
      const currentlyHas = this.pause.getReasons().includes(reason);
      const phase = this.snapshots.current.phase;
      if (!currentlyHas && phase !== 'RACING' && phase !== 'COUNTDOWN') return;
      this.pause.setReason(reason, !currentlyHas);
    });

    this.commands.handle('app.useSetup', ({setup, replace}) => {
      if (this.snapshots.current.phase !== 'MENU' || (setup !== 'A' && setup !== 'B')) return;
      const current = this.session.getSaveData().setup ?? 'A';
      if (current === setup && !replace) return;
      this.session.updateSaveData(d => {
        if (current !== setup) {
          const previous = d.slices ?? {};
          d.slices = d.otherSlices ?? setupDefaults(setup);
          d.otherSlices = previous;
        }
        if (replace) d.slices = sanitizeSlices(replace);
        d.setup = setup;
      });
      this.events.emit('setup.changed', {setup});
    });

    this.commands.handle('app.setSlice', ({ id, enabled }) => {
      // Race rules remain fixed for the entire run, including pauses.
      if (this.snapshots.current.phase !== 'MENU' || !switchIds.includes(id) || typeof enabled !== 'boolean') return;
      if (this.session.getSaveData().slices?.[id] === enabled) return;
      this.session.updateSaveData(d => { d.slices = { ...d.slices, [id]: enabled }; });
      this.events.emit('slice.changed', { id, enabled });
    });

    this.commands.handle('app.updateSettings', (patch) => {
      this.session.updateSettings(patch);
    });
  }

  private startLoop(): void {
    if (typeof requestAnimationFrame === 'undefined' || this.rafId !== null) return;
    this.diagnostics.incrementRaf(1);

    const tick = (nowMs: number) => {
      if (this.disposed) return;

      const { frameDt, alpha } = this.clock.advance(nowMs, this.pause.isPaused(), (dt) => {
        this.stepSimulation(dt);
      });

      if (frameDt > 0) {
        this.fpsSamples++;
        this.fpsAccumulator += frameDt;
        if (this.fpsAccumulator >= 0.5) {
          this.diagnostics.updateFrameStats(Math.round(this.fpsSamples / this.fpsAccumulator));
          this.fpsSamples = 0;
          this.fpsAccumulator = 0;
        }
      }

      const renderDt = frameDt > 0 ? frameDt : this.clock.fixedDt;
      this.features.frame(renderDt);
      for (const stageDef of this.presentationStages) {
        this.registry.get(stageDef.cell).runStage?.(stageDef.stage, renderDt, alpha);
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.diagnostics.incrementRaf(-1);
    }
    this.features.dispose();
    this.registry.disposeAll();
    this.resources.clearAll();
    this.events.clear();
    this.commands.clear();
  }
}
