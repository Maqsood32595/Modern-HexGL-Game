import { PHYSICS_CONFIG } from '../../config/gameConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { InputFrame, MotionProposal } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { CraftTuningChildCell } from './children/craft-tuning-cell';
import { NearMissComboChildCell } from './children/near-miss-combo-cell';
import { InputController } from './input/InputController';
import { ShipPhysicsModel } from './movement/ShipPhysicsModel';

export class ShipControllerCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private inputCtrl!: InputController;
  private physics!: ShipPhysicsModel;
  private unsubs: (() => void)[] = [];

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly craftTuning = new CraftTuningChildCell();
  private readonly nearMissChild = new NearMissComboChildCell();

  private readonly inputFrame: InputFrame = {
    steer: 0,
    throttle: 1,
    brake: 0,
    boost: false,
  };

  private readonly proposal: MotionProposal = {
    previousDistance: 0,
    nextDistance: 0,
    previousOffset: 0,
    nextOffset: 0,
    speed: 0,
    lateralVelocity: 0,
    dt: 1 / PHYSICS_CONFIG.fixedStepHz,
  };

  create(): void {
    this.inputCtrl = new InputController();
    this.physics = new ShipPhysicsModel();
    this.childKernel.register(this.craftTuning);
    this.childKernel.register(this.nearMissChild);
    this.childKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    await this.childKernel.initAll(context);

    this.inputCtrl.attachListeners(
      () => context.commands.dispatch('app.togglePause', { reason: 'USER' }),
      () => {
        const cur = context.session.getSaveData().settings.muted;
        context.commands.dispatch('app.updateSettings', { muted: !cur });
      },
      () => {
        const phase = context.snapshots.current.phase;
        if (phase === 'FINISHED' || phase === 'RESULTS' || phase === 'CRASHED' || phase === 'PAUSED') {
          context.commands.dispatch('app.restartRace', {});
        }
      },
    );

    this.unsubs.push(
      context.commands.handle('app.touchInput', ({ left, right, boost, brake }) => {
        this.inputCtrl.setTouchState(left, right, boost, brake);
      }),
      context.events.on('pause.changed', ({ paused }) => {
        if (paused) this.inputCtrl.clearAll();
      }),
      context.events.on('race.reset', () => this.resetRun()),
      context.events.on('race.started', ({ fullBoostGranted }) => {
        // Keep controls held through the countdown live on the launch tick.
        if (fullBoostGranted) {
          context.snapshots.current.ship.boost = PHYSICS_CONFIG.boostCapacity;
          context.events.emit('boost.changed', { boost: PHYSICS_CONFIG.boostCapacity });
        }
      }),
      context.events.on('track.boostPad', ({ speedBoost, reserveGain }) => {
        if (!context.snapshots.current.rules.padBoost) return;
        this.physics.triggerBoostPad(
          speedBoost,
          reserveGain,
          context.snapshots.current,
          context.events,
          this.craftTuning.getTunedValues(),
        );
      }),
      context.events.on('reward.fullBoostGranted', () => {
        context.session.updateSaveData((d) => {
          d.pendingFullBoost = true;
        });
      }),
    );
  }

  setSimulatedInput(steer: number | null, boost = false): void {
    this.inputCtrl.setTestInput(steer, boost);
  }

  runStage(stage: string, dt: number): void {
    const snap = this.ctx.snapshots.current;
    if (stage === 'input') {
      this.inputCtrl.sampleFrame(this.inputFrame);
      return;
    }
    if (stage === 'predictMotion') {
      this.nearMissChild.stepCooldown(dt);
      this.physics.predict(
        this.inputFrame,
        snap,
        dt,
        this.ctx.events,
        this.proposal,
        this.craftTuning.getTunedValues(),
      );
      return;
    }
    if (stage === 'commitMotion') {
      this.physics.commit(
        this.proposal,
        snap,
        this.ctx.events,
        (p) => this.ctx.snapshots.resolveMotion(p),
        (contact, wallDist, s, ev) => { if (s.rules.nearMiss) this.nearMissChild.evaluate(contact, wallDist, s, ev); },
      );
    }
  }

  pause(): void {
    this.inputCtrl.clearAll();
    this.childKernel.pauseAll();
  }

  resetRun(): void {
    this.inputCtrl.clearAll();
    this.physics.reset();
    this.childKernel.resetAllRuns();
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.inputCtrl.dispose();
    this.childKernel.disposeAll();
  }
}
