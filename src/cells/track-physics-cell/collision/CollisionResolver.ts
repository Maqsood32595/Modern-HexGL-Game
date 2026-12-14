import { PHYSICS_CONFIG } from '../../../config/gameConfig';
import type { CollisionResult, MotionProposal, TrackSample } from '../../../contracts/simulation';

export class CollisionResolver {
  private lastContact = false;
  private impactCooldown = 0;

  reset(): void {
    this.lastContact = false;
    this.impactCooldown = 0;
  }

  resolve(
    proposal: MotionProposal,
    trackSample: TrackSample,
  ): CollisionResult & { startedContact: boolean; endedContact: boolean; shieldDrain: number } {
    this.impactCooldown = Math.max(0, this.impactCooldown - proposal.dt);
    const maxOffset = Math.max(2.5, trackSample.halfWidth - PHYSICS_CONFIG.shipCollisionRadius);
    const absOffset = Math.abs(proposal.nextOffset);
    const wallDistance = Math.max(0, maxOffset - absOffset);

    if (absOffset <= maxOffset) {
      const ended = this.lastContact;
      this.lastContact = false;
      return {
        resolvedOffset: proposal.nextOffset,
        resolvedSpeed: proposal.speed,
        resolvedLateralVelocity: proposal.lateralVelocity,
        impulse: 0,
        side: 0,
        contact: false,
        wallDistance,
        startedContact: false,
        endedContact: ended,
        shieldDrain: 0,
      };
    }

    const side: -1 | 1 = proposal.nextOffset >= 0 ? 1 : -1;
    const penetration = absOffset - maxOffset;
    const resolvedOffset = side * maxOffset;
    const inwardSpeed = Math.abs(proposal.lateralVelocity);
    const impulse = inwardSpeed + penetration * 12;

    const resolvedLateralVelocity = -side * Math.min(8, inwardSpeed * 0.35 + 1.5);
    const scrapeSlowFactor = 1 - Math.min(0.45, proposal.dt * 2.2);
    const resolvedSpeed = Math.max(18, proposal.speed * scrapeSlowFactor);

    let shieldDrain = PHYSICS_CONFIG.scrapeShieldDrainPerSec * proposal.dt;
    let startedContact = false;

    if (!this.lastContact) {
      startedContact = true;
    }

    if (impulse >= PHYSICS_CONFIG.hardImpactImpulseThreshold && this.impactCooldown <= 0) {
      shieldDrain += PHYSICS_CONFIG.hardImpactShieldPenalty;
      this.impactCooldown = PHYSICS_CONFIG.contactCooldownSec;
      startedContact = true;
    }

    this.lastContact = true;

    return {
      resolvedOffset,
      resolvedSpeed,
      resolvedLateralVelocity,
      impulse,
      side,
      contact: true,
      wallDistance: 0,
      startedContact,
      endedContact: false,
      shieldDrain,
    };
  }
}
