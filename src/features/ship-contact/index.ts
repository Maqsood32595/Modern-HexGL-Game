import type { GameFeature } from '../../contracts/feature';
import { hullGap, touching } from '../../shared/utils/shipContact';
import { clamp } from '../../shared/math/mathUtils';
import type { RivalSnapshot } from '../../contracts/simulation';

export default {
  configure(rules, enabled) { rules.shipContact = enabled; },
  mount({snap, emit}) {
    // Track the pair until the hulls have separated. Weak keys let despawned
    // ships leave the simulation without retaining a history of the run.
    let contacts = new WeakMap<RivalSnapshot, -1 | 1>();
    return {
      reset() { contacts = new WeakMap(); },
      afterStep(dt) {
        const player = snap.ship;
        const edge = snap.track.halfWidth - 1.55;
        for (const rival of snap.rivals) {
          const gap = hullGap(snap, rival);
          const dx = player.lateralOffset - rival.lateralOffset;
          if (Math.abs(gap) > 6.5 || Math.abs(dx) > 4.4) contacts.delete(rival);
          if (!touching(snap, rival)) continue;

          const smooth = snap.rules.smoothContact;
          const previous = contacts.get(rival);
          const side = smooth && previous ? previous :
            dx > 0 || (dx === 0 && player.lateralOffset < 0) ? 1 : -1;
          const offset = (player.lateralOffset + rival.lateralOffset) / 2;
          const center = clamp(offset, -edge + 1.85, edge - 1.85);
          // Keep a stable separation axis while the hulls slide past. Limit
          // positional correction to a physical sideways speed, even at a rail.
          const limit = smooth ? 12 * dt : Infinity;
          player.lateralOffset += clamp(center + side*1.85 - player.lateralOffset,-limit,limit);
          rival.lateralOffset += clamp(center - side*1.85 - rival.lateralOffset,-limit,limit);
          if (previous) continue;
          contacts.set(rival,side);

          const closing = Math.abs(player.speed - rival.speed);
          const impulse = Math.min(18, 4 + closing * .15 + Math.abs(player.lateralVelocity) * .45);
          player.speed *= 1 - impulse * .008;
          rival.speed *= 1 - impulse * .006;
          player.lateralVelocity = side * impulse * .65;
          rival.bank += clamp(-side*.34-rival.bank, smooth ? -3*dt : -1, smooth ? 3*dt : 1);
          emit('ship.contact', { offset, distance: player.distance + gap * .5, side, impulse });
        }
      },
    };
  },
} satisfies GameFeature;
