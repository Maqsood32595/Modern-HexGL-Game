import { PHYSICS_CONFIG } from '../../../config/gameConfig';
import type { TypedEventBus } from '../../../contracts/kernel';
import type { InputFrame, MotionProposal, RaceSnapshot } from '../../../contracts/simulation';
import { clamp, damp } from '../../../shared/math/mathUtils';
import type { TunedPhysicsValues } from '../children/craft-tuning-cell';

const DEFAULT_TUNED: TunedPhysicsValues = {
  normalMaxSpeed: PHYSICS_CONFIG.normalMaxSpeed,
  boostMaxSpeed: PHYSICS_CONFIG.boostMaxSpeed,
  normalAcceleration: PHYSICS_CONFIG.normalAcceleration,
  boostAcceleration: PHYSICS_CONFIG.boostAcceleration,
  maxLateralSpeed: PHYSICS_CONFIG.maxLateralSpeed,
  steeringResponse: PHYSICS_CONFIG.steeringResponse,
  shieldCapacity: 100,
};

export class ShipPhysicsModel {
  private wasBoosting = false;
  private padBonusTimer = 0;
  private timeAccum = 0;

  reset(): void {
    this.wasBoosting = false;
    this.padBonusTimer = 0;
    this.timeAccum = 0;
  }

  triggerBoostPad(
    speedBoost: number,
    reserveGain: number,
    snap: RaceSnapshot,
    events: TypedEventBus,
    tuned: TunedPhysicsValues = DEFAULT_TUNED,
  ): void {
    this.padBonusTimer = 1.1 + (snap.rules.parts[3]??0)*.1;
    // A pad must never slow a ship already above its damaged cruise limit.
    snap.ship.speed = Math.max(snap.ship.speed, Math.min(tuned.boostMaxSpeed + 12, snap.ship.speed + speedBoost));
    const prevBoost = snap.ship.boost;
    snap.ship.boost = clamp(prevBoost + reserveGain, 0, PHYSICS_CONFIG.boostCapacity);
    if (snap.ship.boost !== prevBoost) {
      events.emit('boost.changed', { boost: snap.ship.boost });
    }
  }

  predict(
    input: Readonly<InputFrame>,
    snap: RaceSnapshot,
    dt: number,
    events: TypedEventBus,
    outProposal: MotionProposal,
    tuned: TunedPhysicsValues = DEFAULT_TUNED,
  ): MotionProposal {
    const ship = snap.ship;
    this.timeAccum += dt;
    this.padBonusTimer = Math.max(0, this.padBonusTimer - dt);

    ship.hoverOffset =
      PHYSICS_CONFIG.hoverBaseHeight +
      Math.sin(this.timeAccum * PHYSICS_CONFIG.hoverBobFrequency) * PHYSICS_CONFIG.hoverBobAmplitude;

    if (snap.phase !== 'RACING') {
      outProposal.previousDistance = ship.distance;
      outProposal.nextDistance = ship.distance;
      outProposal.previousOffset = ship.lateralOffset;
      outProposal.nextOffset = ship.lateralOffset;
      outProposal.speed = ship.speed;
      outProposal.lateralVelocity = ship.lateralVelocity;
      outProposal.dt = dt;
      return outProposal;
    }

    const steering = clamp(input.steer, -1, 1);
    ship.drifting = snap.rules.drift && input.brake > 0 && Math.abs(steering) > 0.2 && ship.speed > 45;
    ship.drafting = !snap.endless && snap.rules.drafting && ship.speed > 50 && snap.rivals.some(rival => {
      const gap = rival.distance - ship.distance;
      return gap > 5 && gap < 38 && Math.abs(rival.lateralOffset - ship.lateralOffset) < 3.4;
    });
    const surge = snap.rules.overdrive > 0;
    const wantsBoost = !input.brake && (surge || (input.boost && ship.boost > 1.5) || this.padBonusTimer > 0);
    ship.boosting = wantsBoost;

    if (wantsBoost !== this.wasBoosting) {
      this.wasBoosting = wantsBoost;
      if (wantsBoost) {
        events.emit('boost.started', { boost: ship.boost });
      } else {
        events.emit('boost.ended', {});
      }
    }

    const prevBoost = ship.boost;
    if (!surge && input.boost && !input.brake && ship.boost > 0) {
      ship.boost = Math.max(0, ship.boost - PHYSICS_CONFIG.boostConsumptionPerSec * (1-(snap.rules.parts[4]??0)*.05) * dt);
    } else if (!input.boost || input.brake) {
      const recovery = (snap.rules.boostRegen ? PHYSICS_CONFIG.boostPassiveRegenPerSec : 0) + (ship.drafting ? 13+(snap.rules.parts[5]??0)*2 : 0) + (ship.drifting ? 21 : 0);
      ship.boost = Math.min(
        PHYSICS_CONFIG.boostCapacity,
        ship.boost + recovery * dt,
      );
    }
    if (Math.abs(ship.boost - prevBoost) > 0.05) {
      events.emit('boost.changed', { boost: ship.boost });
    }

    const targetMax = wantsBoost ? tuned.boostMaxSpeed + (surge ? 18 : 0) : tuned.normalMaxSpeed + (ship.drafting ? 12 : 0);
    if (input.brake > 0) {
      ship.speed = Math.max(12, ship.speed - (ship.drifting ? 14 : PHYSICS_CONFIG.brakingDeceleration) * input.brake * dt);
    } else if (ship.speed < targetMax) {
      const accel = wantsBoost ? tuned.boostAcceleration : tuned.normalAcceleration;
      ship.speed = Math.min(targetMax, ship.speed + accel * input.throttle * dt);
    } else {
      ship.speed = Math.max(targetMax, ship.speed - PHYSICS_CONFIG.coastDrag * dt);
    }

    // A bend pushes the hull outwards with speed squared. Normal class
    // supplies gentle centering assistance when the pilot releases steer.
    const assist = !snap.rules.steeringAssist ? 0 : snap.difficulty === 'normal' ? 0.58 : snap.difficulty === 'hard' ? 0.34 : 0.16;
    const slip = clamp(snap.track.curvature * ship.speed ** 2 * 0.043, -9, 9);
    const center = assist * ship.lateralOffset * (1 - Math.abs(steering));
    const targetLatVel = steering * tuned.maxLateralSpeed * (ship.drifting ? 1.35 : 1) - slip - center;
    const returning = snap.rules.widen && Math.abs(steering) < .1;
    const response = tuned.steeringResponse * (ship.drifting ? 0.58 : returning ? 1.45 : 1);
    ship.lateralVelocity = damp(ship.lateralVelocity, targetLatVel, response, dt);

    const targetBank = clamp(ship.lateralVelocity / tuned.maxLateralSpeed, -1, 1) * PHYSICS_CONFIG.maxBankRad;
    ship.bank = damp(ship.bank, targetBank, 11, dt);

    outProposal.previousDistance = ship.distance;
    outProposal.nextDistance = ship.distance + ship.speed * dt;
    outProposal.previousOffset = ship.lateralOffset;
    outProposal.nextOffset = ship.lateralOffset + ship.lateralVelocity * dt;
    outProposal.speed = ship.speed;
    outProposal.lateralVelocity = ship.lateralVelocity;
    outProposal.dt = dt;
    return outProposal;
  }

  commit(
    proposal: Readonly<MotionProposal>,
    snap: RaceSnapshot,
    events: TypedEventBus,
    resolveMotion: (p: MotionProposal) => {
      resolvedOffset: number;
      resolvedSpeed: number;
      resolvedLateralVelocity: number;
      contact: boolean;
      wallDistance: number;
    },
    onNearMissCheck?: (contact: boolean, wallDistance: number, snap: RaceSnapshot, events: TypedEventBus) => void,
  ): void {
    if (snap.phase !== 'RACING') return;

    const resolved = resolveMotion(proposal);
    const ship = snap.ship;
    ship.distance = proposal.nextDistance;
    ship.lateralOffset = resolved.resolvedOffset;
    ship.speed = resolved.resolvedSpeed;
    ship.lateralVelocity = resolved.resolvedLateralVelocity;

    onNearMissCheck?.(resolved.contact, resolved.wallDistance, snap, events);
  }
}
