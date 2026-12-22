import { baseRules } from '../contracts/feature';
import { STARTER_CRAFT, GAMEPLAY_CONFIG, PHYSICS_CONFIG } from '../config/gameConfig';
import type { SnapshotService } from '../contracts/kernel';
import type { CollisionResult, MotionProposal, RaceSnapshot, RivalSnapshot, ShipState, TrackSample } from '../contracts/simulation';

function createInitialRivals(): RivalSnapshot[] {
  return [
    { id: 0, craftId: 'phantom-x1', distance: 18, lateralOffset: -4.2, speed: 0, bank: 0, colorHex: 0xff4c29 },
    { id: 1, craftId: 'vortex-s2', distance: 32, lateralOffset: 4.2, speed: 0, bank: 0, colorHex: 0x00e5ff },
    { id: 2, craftId: 'feisar', distance: 46, lateralOffset: 0, speed: 0, bank: 0, colorHex: 0xa855f7 },
  ];
}

function createInitialShip(): ShipState {
  return {
    distance: 0,
    lateralOffset: 0,
    speed: 0,
    lateralVelocity: 0,
    bank: 0,
    boost: 45,
    boosting: false,
    drifting: false,
    drafting: false,
    hoverOffset: PHYSICS_CONFIG.hoverBaseHeight,
    shield: GAMEPLAY_CONFIG.shieldCapacity,
    nearMissActive: false,
    combo: 0,
  };
}

function createInitialTrackSample(): TrackSample {
  return {
    distance: 0,
    position: { x: 0, y: 0, z: 0 },
    tangent: { x: 0, y: 0, z: 1 },
    normal: { x: 0, y: 1, z: 0 },
    binormal: { x: 1, y: 0, z: 0 },
    curvature: 0,
    halfWidth: 13,
    bankAngle: 0,
  };
}

export class SnapshotBuffer implements SnapshotService {
  course?: SnapshotService['course'];
  readonly current: RaceSnapshot = {
    phase: 'BOOT',
    trackId: 'cityscape-reborn',
    craftId: STARTER_CRAFT,
    rules: baseRules(),
    pickupCoins: 0,
    dodges: 0,
    dodgeScore: 0,
    tierBonuses: true,
    endless: false,
    pickups: {
      speedPads: 0, healthPads: 0, speed: 0, health: 0, totalSpeed: 0, totalHealth: 0,
      missedSpeed: 0, missedHealth: 0, completedLaps: [],
    },
    difficulty: 'normal',
    position: 4,
    previousShip: createInitialShip(),
    ship: createInitialShip(),
    rivals: createInitialRivals(),
    track: createInitialTrackSample(),
    trackLength: 2400,
    lap: 1,
    totalLaps: GAMEPLAY_CONFIG.totalLaps,
    currentLapTimeSec: 0,
    elapsedTimeSec: 0,
    countdownValue: GAMEPLAY_CONFIG.countdownSeconds,
    lastLapTimeSec: null,
    bestLapSec: null,
    bestRaceSec: null,
    creditsEarned: 0,
    score: 0,
    nearMissCount: 0,
    boostChain: 0,
    repairUsedThisRace: false,
    collisionImpulse: 0,
    wallContact: false,
    crashReason: null,
    pausedReasons: [],
  };

  private trackSamplerFn: ((distance: number, out?: TrackSample) => TrackSample) | null = null;
  private motionResolverFn: ((proposal: MotionProposal) => CollisionResult) | null = null;

  getReadOnly(): Readonly<RaceSnapshot> {
    return this.current;
  }

  getTrackSampler(): ((distance: number, out?: TrackSample) => TrackSample) | null {
    return this.trackSamplerFn;
  }

  setTrackSampler(fn: (distance: number, out?: TrackSample) => TrackSample): void {
    this.trackSamplerFn = fn;
  }

  setMotionResolver(fn: (proposal: MotionProposal) => CollisionResult): void {
    this.motionResolverFn = fn;
  }

  resolveMotion(proposal: MotionProposal): CollisionResult {
    if (!this.motionResolverFn) {
      return {
        resolvedOffset: proposal.nextOffset,
        resolvedSpeed: proposal.speed,
        resolvedLateralVelocity: proposal.lateralVelocity,
        impulse: 0,
        side: 0,
        contact: false,
        wallDistance: 10,
      };
    }
    return this.motionResolverFn(proposal);
  }

  capturePreviousShip(): void {
    if (this.current.rules.smoothContact) {
      for (const r of this.current.rivals) {
        const old = r.previous ??= {distance:0,offset:0,bank:0};
        old.distance = r.distance;
        old.offset = r.lateralOffset;
        old.bank = r.bank;
      }
    }
    const p = this.current.previousShip;
    const s = this.current.ship;
    p.distance = s.distance;
    p.lateralOffset = s.lateralOffset;
    p.speed = s.speed;
    p.lateralVelocity = s.lateralVelocity;
    p.bank = s.bank;
    p.boost = s.boost;
    p.boosting = s.boosting;
    p.drifting = s.drifting;
    p.drafting = s.drafting;
    p.hoverOffset = s.hoverOffset;
    p.shield = s.shield;
    p.nearMissActive = s.nearMissActive;
    p.combo = s.combo;
  }

  resetRaceState(): void {
    const c = this.current;
    c.position = 4;
    c.ship = createInitialShip();
    c.previousShip = createInitialShip();
    c.rivals = createInitialRivals();
    c.lap = 1;
    c.currentLapTimeSec = 0;
    c.elapsedTimeSec = 0;
    c.countdownValue = GAMEPLAY_CONFIG.countdownSeconds;
    c.lastLapTimeSec = null;
    c.creditsEarned = 0;
    c.pickupCoins = 0;
    c.dodges = 0;
    c.dodgeScore = 0;
    c.score = 0;
    c.nearMissCount = 0;
    c.boostChain = 0;
    c.repairUsedThisRace = false;
    c.collisionImpulse = 0;
    c.wallContact = false;
    c.crashReason = null;
  }
}
