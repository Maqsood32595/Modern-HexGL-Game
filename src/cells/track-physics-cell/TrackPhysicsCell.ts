import { getTrackConfig, circuits } from '../../config/trackLayoutConfig';
import { EndlessRankingsCell } from './children/endless-rankings-cell';
import { EndlessLoopCell } from './children/endless-loop-cell';
import { PickupCounterCell } from './children/pickup-counter-cell';
import { sliceEnabled } from '../../kernel/SliceSwitches';
import { STARTER_CRAFT, fleet, DIFFICULTY_PROFILES, GAMEPLAY_CONFIG, raceSpec } from '../../config/gameConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { CollisionResult, DifficultyTier, MotionProposal, TrackId } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { DifficultyRivalsChildCell } from './children/difficulty-rivals-cell';
import { RaceDirectorCell } from './children/race-director-cell';
import { TriggerPadsChildCell } from './children/trigger-pads-cell';
import { CollisionResolver } from './collision/CollisionResolver';
import { RaceProgression } from './progression/RaceProgression';
import { type BoostPadDef, type RepairPadDef, TrackSpline } from './spline/TrackSpline';
import { toTrackDefinition } from './tracks/cityscape-reborn.track';

export class TrackPhysicsCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private currentTrackId: TrackId = 'cityscape-reborn';
  private spline!: TrackSpline;
  private readonly courses = new Map<TrackId,TrackSpline>();

  private course(id:TrackId):TrackSpline {
    let spline = this.courses.get(id);
    if (!spline) {
      const def=toTrackDefinition(id);
      const widen=this.ctx?.snapshots.current.rules.widen;
      spline = new TrackSpline(widen ? {...def,controlPoints:widen(getTrackConfig(id))} : def);
      this.courses.set(id,spline);
    }
    return spline;
  }
  private boostPads: BoostPadDef[] = [];
  private repairPads: RepairPadDef[] = [];
  private collision!: CollisionResolver;
  private progression!: RaceProgression;
  private unsubs: (() => void)[] = [];

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly triggerPadsChild = new TriggerPadsChildCell();
  private readonly pickupCounter = new PickupCounterCell();
  private readonly loop = new EndlessLoopCell();
  private readonly director = new RaceDirectorCell();
  private readonly rivalsChild = new DifficultyRivalsChildCell();

  create(): void {
    this.collision = new CollisionResolver();
    this.childKernel.register(this.triggerPadsChild);
    this.childKernel.register(this.rivalsChild);
    this.childKernel.register(this.director);
    this.childKernel.register(new EndlessRankingsCell());
    this.childKernel.register(this.loop);
    this.childKernel.register(this.pickupCounter);
    this.childKernel.createAll();
    this.loadTrackGeometry('cityscape-reborn', false);
  }

  private loadTrackGeometry(trackId: TrackId, emitReady: boolean): void {
    this.currentTrackId = trackId;
    const def = toTrackDefinition(trackId);
    this.spline = this.course(trackId);
    this.boostPads = def.boostPadFractions.map((item, idx) => ({
      id: `pad-${trackId}-${idx}`,
      distance: item.fraction * this.spline.length,
      lateralOffset: item.offset,
      halfWidth: 3.6,
      halfLength: 6.5,
      speedBoost: 24,
      reserveGain: 28,
    }));
    this.repairPads = (def.repairPadFractions ?? []).map((item, idx) => ({
      id: `repair-${trackId}-${idx}`,
      distance: item.fraction * this.spline.length,
      lateralOffset: item.offset,
      halfWidth: 3.6,
      halfLength: 6.0,
      shieldGain: GAMEPLAY_CONFIG.repairPadRestoreAmount,
    }));
    this.progression = new RaceProgression(
      this.spline.length,
      def.checkpointsCount,
      this.boostPads,
      this.repairPads,
    );
    if (this.ctx) {
      this.ctx.snapshots.current.trackId = trackId;
      this.ctx.snapshots.current.trackLength = this.spline.length;
      this.spline.sample(this.ctx.snapshots.current.ship.distance, this.ctx.snapshots.current.track);
      if (emitReady) {
        this.ctx.events.emit('track.ready', {
          trackId,
          length: this.spline.length,
          checkpoints: def.checkpointsCount,
          boostPads: this.boostPads.length,
          repairPads: this.repairPads.length,
        });
      }
    }
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    await this.childKernel.initAll(context);

    const save = context.session.getSaveData();
    if (save.selectedTrackId && save.selectedTrackId !== this.currentTrackId) {
      this.loadTrackGeometry(save.selectedTrackId, false);
    }
    if (save.selectedDifficulty) {
      context.snapshots.current.difficulty = save.selectedDifficulty;
    }
    context.snapshots.current.trackId = this.currentTrackId;
    context.snapshots.current.trackLength = this.spline.length;
    context.snapshots.course = id => this.course(id);
    context.snapshots.setTrackSampler((distance, out) => this.spline.sample(distance, out));
    context.snapshots.setMotionResolver((proposal) => this.resolveMotion(proposal));

    this.unsubs.push(
      context.events.on('course.changed',()=>{
        this.courses.clear();
        const allowed=circuits(context.snapshots.current.rules);
        if(!allowed.some(t=>t.id===this.currentTrackId)){
          this.loadTrackGeometry(allowed[0]!.id,false);
          context.session.updateSaveData(d=>{d.selectedTrackId=this.currentTrackId;});
          context.events.emit('track.selected',{trackId:this.currentTrackId});
        }else this.loadTrackGeometry(this.currentTrackId,false);
      }),
      context.commands.handle('app.selectTrack', ({ trackId }) => {
        if (context.snapshots.current.phase !== 'MENU') return;
        if(!circuits(context.snapshots.current.rules).some(t=>t.id===trackId)) return;
        this.loadTrackGeometry(trackId, true);
        context.session.updateSaveData((d) => {
          d.selectedTrackId = trackId;
        });
        context.events.emit('track.selected', { trackId });
      }),
      context.commands.handle('app.selectDifficulty', ({ difficulty }) => {
        if (context.snapshots.current.phase !== 'MENU') return;
        context.snapshots.current.difficulty = difficulty;
        context.session.updateSaveData((d) => {
          d.selectedDifficulty = difficulty;
        });
        context.events.emit('difficulty.selected', { difficulty });
      }),
      context.events.on('storage.loaded', (loaded) => {
        if (loaded.selectedTrackId && loaded.selectedTrackId !== this.currentTrackId) {
          this.loadTrackGeometry(loaded.selectedTrackId, true);
        }
        if (loaded.selectedDifficulty) {
          context.snapshots.current.difficulty = loaded.selectedDifficulty as DifficultyTier;
        }
      }),
      context.events.on('race.reset', () => {
        this.resetRun();
        const snap = context.snapshots.current;
        const save = context.session.getSaveData();
        if (save.selectedTrackId && save.selectedTrackId !== this.currentTrackId) {
          this.loadTrackGeometry(save.selectedTrackId, true);
        }
        if (snap.endless||snap.solo) {
          snap.rivals.length = 0;
          snap.position = 1;
          return;
        }
        const rookie = (save.bestRaceSec === null&&!save.stars?.some(Boolean)) || !sliceEnabled(save.slices, 'mixedGrid');
        const opponents = fleet(snap.rules).filter(spec => spec.id !== snap.craftId);
        snap.rivals.forEach((rival, i) => {
          rival.craftId = rookie ? STARTER_CRAFT : opponents[i % opponents.length]!.id;
        });
      }),
      context.events.on('ship.contact', () => {
        const snap = context.snapshots.current;
        if (snap.phase === 'RACING' && snap.rules.coinRates) this.progression.markDamageTaken();
      }),
      context.events.on('race.started', () => this.resetRun()),
      context.events.on('reward.repairGranted', ({ amount }) => {
        const snap = this.ctx.snapshots.current;
        if (snap.phase !== 'CRASHED' || snap.repairUsedThisRace) return;
        snap.repairUsedThisRace = true;
        snap.crashReason = null;
        const maxShield = raceSpec(snap).shieldCapacity;
        snap.ship.shield = Math.min(maxShield, amount);
        snap.ship.lateralOffset = 0;
        snap.ship.lateralVelocity = 0;
        snap.ship.bank = 0;
        snap.ship.speed = Math.max(35, snap.ship.speed);
        this.collision.reset();
        this.director.resumeAfterRepair();
        this.ctx.events.emit('shield.changed', { shield: snap.ship.shield, delta: snap.ship.shield });
      }),
    );

    context.events.emit('track.ready', {
      trackId: this.currentTrackId,
      length: this.spline.length,
      checkpoints: toTrackDefinition(this.currentTrackId).checkpointsCount,
      boostPads: this.boostPads.length,
      repairPads: this.repairPads.length,
    });
  }

  getBoostPads(): readonly BoostPadDef[] {
    return this.boostPads;
  }

  getRepairPads(): readonly RepairPadDef[] {
    return this.repairPads;
  }

  runStage(stage: string, dt: number): void {
    const snap = this.ctx.snapshots.current;
    if (stage === 'trackSample') {
      this.spline.sample(snap.ship.distance, snap.track);
      return;
    }

    if (stage !== 'progress') return;
    if (snap.phase !== 'RACING') {
      this.director.tick();
      return;
    }

    snap.elapsedTimeSec += dt;
    snap.currentLapTimeSec += dt;
    snap.position = snap.endless ? 1 : this.rivalsChild.stepRivals(snap, this.ctx.snapshots.getTrackSampler()!, dt);

    const prevDist = snap.previousShip.distance;
    const nextDist = snap.ship.distance;
    const def = toTrackDefinition(this.currentTrackId);
    const out = this.progression.update(prevDist, nextDist, snap.ship.lateralOffset, dt, snap.lap, snap.totalLaps);

    if (out.boostPadsHit.length > 0 || out.repairPadsHit.length > 0) {
      this.triggerPadsChild.handlePadsHit(out.boostPadsHit, out.repairPadsHit, snap);
    }

    this.pickupCounter.recordPassed(snap,this.boostPads,this.repairPads);

    if (out.checkpointHit !== null) {
      this.ctx.events.emit('track.checkpoint', {
        index: out.checkpointHit,
        total: def.checkpointsCount,
        lap: snap.lap,
      });
    }

    if (out.lapCompleted && snap.endless) {
      this.collision.reset();
      this.loop.crossLine(id => this.loadTrackGeometry(id, true));
      return;
    }

    if (out.lapCompleted) {
      const lapTime = snap.currentLapTimeSec;
      snap.lastLapTimeSec = lapTime;
      const prevBestLap = snap.bestLapSec;
      if (prevBestLap === null || lapTime < prevBestLap) {
        snap.bestLapSec = lapTime;
        if(!snap.solo&&snap.career===undefined) this.ctx.session.updateSaveData((d) => {
          d.bestLapSec = lapTime;
        });
      }
      const pays = sliceEnabled(this.ctx.session.getSaveData().slices, 'coinProgression');
      const rates = snap.rules.coinRates?.[snap.difficulty];
      const creditMult = DIFFICULTY_PROFILES[snap.difficulty].creditMult;
      if (out.lapCompleted.cleanLap) {
        if (pays) snap.creditsEarned += rates?.clean ?? Math.round(GAMEPLAY_CONFIG.cleanLapBonusCredits * creditMult);
        snap.score += 500;
      }
      this.ctx.events.emit('lap.completed', {
        lap: out.lapCompleted.lap,
        totalLaps: snap.totalLaps,
        lapTimeSec: lapTime,
        cleanLap: out.lapCompleted.cleanLap,
      });
      snap.currentLapTimeSec = 0;

      if (out.raceFinished) {
        if (pays&&!snap.solo) {
          const podiumBonus = (rates?.podium ?? [400,200,100])[snap.position-1] ?? 0;
          const finish=rates ? rates.finish + podiumBonus
            : Math.round((GAMEPLAY_CONFIG.finishBaseCredits + podiumBonus) * creditMult);
          snap.creditsEarned += Math.round(finish*snap.totalLaps/GAMEPLAY_CONFIG.totalLaps);
        }
        const raceTime = snap.elapsedTimeSec;
        const prevBestRace = snap.bestRaceSec;
        if (prevBestRace === null || raceTime < prevBestRace) {
          snap.bestRaceSec = raceTime;
          if(!snap.solo&&snap.career===undefined) this.ctx.session.updateSaveData((d) => {
            d.bestRaceSec = raceTime;
          });
        }
        this.ctx.session.updateSaveData((d) => {
          d.credits += snap.creditsEarned;
        });
        this.ctx.events.emit('race.finished', {
          elapsedTimeSec: raceTime,
          bestLapSec: snap.bestLapSec,
          creditsEarned: snap.creditsEarned + snap.pickupCoins,
        });
      } else {
        snap.lap++;
      }
    }
  }

  private resolveMotion(proposal: MotionProposal): CollisionResult {
    const sample = this.spline.sample(proposal.nextDistance);
    const res = this.collision.resolve(proposal, sample);
    const snap = this.ctx.snapshots.current;

    snap.wallContact = res.contact;
    snap.collisionImpulse = res.impulse;

    if (res.startedContact && res.side !== 0) {
      this.ctx.events.emit('collision.started', { side: res.side, impulse: res.impulse });
    } else if (res.endedContact) {
      this.ctx.events.emit('collision.ended', {});
    }

    if (snap.phase === 'RACING' && ((snap.rules.coinRates && res.contact) ||
        (snap.rules.wallDamage && res.shieldDrain > 0))) this.progression.markDamageTaken();
    if (snap.rules.wallDamage && res.shieldDrain > 0 && snap.phase === 'RACING') {
      const prevShield = snap.ship.shield;
      snap.ship.shield = Math.max(0, prevShield - res.shieldDrain*(1-(snap.rules.parts[6]??0)*.06));
      const delta = snap.ship.shield - prevShield;
      if (delta !== 0) {
        this.ctx.events.emit('shield.changed', { shield: snap.ship.shield, delta });
      }
      if (!snap.endless && snap.ship.shield <= 0) {
        snap.crashReason = 'SHIELD_DEPLETED';
        this.ctx.events.emit('race.crashed', {
          reason: snap.crashReason,
          elapsedTimeSec: snap.elapsedTimeSec,
        });
      }
    }

    return res;
  }

  resetRun(): void {
    this.collision.reset();
    this.progression.reset();
    this.childKernel.resetAllRuns();
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.ctx.snapshots.course = undefined;
    this.courses.clear();
    this.childKernel.disposeAll();
  }
}
