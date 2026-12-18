import type { GameFeature } from '../../contracts/feature';
import { fleet } from '../../config/gameConfig';
import { touching } from '../../shared/utils/shipContact';
import type { RivalSnapshot } from '../../contracts/simulation';

export default {
  configure(rules, enabled) { rules.dodgeMode = enabled; },
  mount({snap, on, emit}) {
    const touched = new WeakSet<RivalSnapshot>();
    let id = 0;
    let spacing = 100;
    on('endless.advanced', () => { snap.rivals.length = 0; });
    return {
      reset() { id = 0; spacing = 100; },
      step(dt) {
        if (!snap.endless) return;
        const {rivals,ship} = snap;
        for (let i=rivals.length-1; i>=0; i--) {
          const r = rivals[i]!;
          r.distance += r.speed * dt;
          r.bank *= 1 - Math.min(1, 6*dt);
          // The first contact settles this ship permanently, even at zero
          // score or with physical bumps disabled. Never credit it on exit.
          if (!touched.has(r) && touching(snap,r)) {
            touched.add(r);
            const closing = Math.abs(ship.speed-r.speed);
            const damage = Math.min(ship.shield,
              Math.round(snap.rules.trafficDamage * (1 + Math.min(1,closing/100))));
            if (damage > 0) {
              ship.shield -= damage;
              emit('shield.changed',{shield:ship.shield,delta:-damage});
            }
            const lostPoints = Math.min(snap.dodgeScore, snap.rules.dodgePenalty);
            snap.dodgeScore -= lostPoints;
            emit('traffic.hit',{damage,lostPoints});
          }
          if (ship.distance - r.distance > 6) {
            if (!touched.has(r)) {
              snap.dodgeScore++;
              emit('traffic.dodged', {count: ++snap.dodges});
            }
            rivals.splice(i,1);
          } else if (r.distance >= snap.trackLength) {
            rivals.splice(i,1);
          }
        }

        // At least 1.25 s of lead at the current closing speed. Each wave
        // occupies one lane. Hold the next spawn until the gap is open.
        const pace = 37 + Math.random()*16;
        const lead = Math.max(155, (ship.speed - pace)*1.25);
        const distance = ship.distance + lead + Math.random()*28;
        if (rivals.length >= 3 || distance + 115 >= snap.trackLength ||
            rivals.some(r => distance - r.distance < spacing)) return;
        const CRAFT_CATALOG=fleet(snap.rules);
        const craft = CRAFT_CATALOG[Math.floor(Math.random()*CRAFT_CATALOG.length)]!;
        const lane = Math.floor(Math.random()*3) - 1;
        rivals.push({
          id: ++id, craftId:craft.id, distance, speed:pace, lateralOffset:lane * 6.3,
          bank:0, colorHex:craft.accentHex,
        });
        spacing = 88 + Math.random()*46;
      },
    };
  },
} satisfies GameFeature;
