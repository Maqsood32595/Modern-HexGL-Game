import type { GameFeature } from '../../contracts/feature';
import { DIFFICULTY_PROFILES, raceSpec } from '../../config/gameConfig';
import { clamp } from '../../shared/math/mathUtils';
import { circuitPads } from '../../shared/pickups';

// Each pilot has a preferred line, finite energy, and a separate boost clock.
// All targets pass through the same fixed-step throttle and steering limits.
const levels = {
  normal: { launch:36, cruise:1.17, ceiling:1.535, chase:.34, replenish:6, cooldown:4.2, intent:-5 },
  hard:   { launch:40, cruise:1.27, ceiling:1.55, chase:.42, replenish:8, cooldown:3.4, intent:0 },
  expert: { launch:46, cruise:1.35, ceiling:1.56, chase:.5, replenish:10, cooldown:2.8, intent:2 },
};
const pilots = [
  { lane:-5.6, brake:4, bias:0, timing:.05 },
  { lane:5.6, brake:2, bias:-2, timing:.55 },
  { lane:0, brake:5, bias:-3, timing:1 },
];
const fresh = () => pilots.map(() => ({ reserve:65, ready:0, until:0, side:0 }));

export default {
  mount({snap,sample}) {
    let states = fresh();
    let recent = 0;
    return {
      reset() { states = fresh(); recent = 0; },
      step(dt) {
        if (snap.endless) return;
        const {ship,elapsedTimeSec:now,difficulty,trackLength} = snap;
        const spec = raceSpec(snap);
        const level = levels[difficulty];
        const base = 100 * spec.speedMult * DIFFICULTY_PROFILES[difficulty].playerSpeedMult;
        recent += (ship.speed - recent) * Math.min(1,dt/1.6);
        for (let i=0;i<snap.rivals.length;i++) {
          const r = snap.rivals[i]!, style = snap.rules.pilot?.(snap.trackId,i), pilot = style ?? pilots[i]!, state = states[i]!;
          const gap = ship.distance - r.distance;
          const turn = clamp(sample(r.distance + r.speed*.38).curvature * 100,-1,1);
          const remaining = trackLength * snap.totalLaps - r.distance;
          const attack = gap > -12 && gap < (style?.reach ?? 120);
          const sprint = remaining < base*(style?.sprint ?? 2.2);
          const canPass = gap > 0 && gap < 52 && r.speed >= ship.speed - 12;
          if (now >= state.ready && state.reserve >= 34 && r.speed > base*.83 &&
              (sprint || canPass || (attack && Math.abs(turn)<.52) || gap>32)) {
            state.until = now + 1.05 + i*.11;
            state.ready = state.until + level.cooldown + pilot.timing;
          }
          const boosting = now < state.until && state.reserve > 0;
          state.reserve = clamp(state.reserve + (boosting ? -26 : level.replenish)*dt,0,100);

          // Find an open passing lane early and hold it until the tail clears.
          let lane = pilot.lane + turn * (style?.turnIn ?? 2);
          if (gap >= -14 && gap < 68) {
            if (!state.side) {
              const dx = r.lateralOffset - ship.lateralOffset;
              state.side = Math.abs(dx) > 1 ? Math.sign(dx) : (i%2 ? 1 : -1);
            }
            if (Math.abs(ship.lateralOffset + state.side*5.3)>9) state.side *= -1;
            lane = ship.lateralOffset + state.side*5.3;
          } else {
            state.side = 0;
            if (snap.rules.padBoost && gap < -20) {
              for (const pad of circuitPads(snap.trackId)) {
                const ahead = pad.fraction*trackLength - r.distance%trackLength;
                if (pad.kind !== 'speed' || ahead < 0 || ahead > r.speed*.64) continue;
                if (Math.abs(pad.offset - r.lateralOffset) < 6.5) {
                  lane = pad.offset;
                  if (ahead < r.speed*dt && Math.abs(r.lateralOffset-pad.offset) < 2.8) {
                    state.reserve = Math.min(100,state.reserve+20);
                    state.until = Math.max(state.until,now+.85);
                    state.ready = Math.max(state.ready,state.until+1);
                  }
                }
                break;
              }
            }
          }

          // React to sustained pace and the gap. No change to distance or
          // instant speed, and no extra catch-up in the final sprint.
          const pressure = clamp(gap * level.chase,-22, sprint ? 5 : 28);
          const cruise = Math.max(base*level.cruise, recent*.995);
          const desired = cruise + pressure + level.intent + pilot.bias -
            Math.abs(turn)*pilot.brake + (boosting ? 24 : 0);
          const cap = base*(level.ceiling - (boosting ? 0 : gap > 28 ? .015 : .07));
          const plan = r.plan ??= {targetSpeed:0,acceleration:0,lane:0,boosting:false};
          const leadPace = Math.max(base*.96,recent + 9 + (gap+55)*.27);
          plan.targetSpeed = Math.min(cap,desired, gap < -55 && !sprint ? leadPace : Infinity);
          const launchBoost = now < 2.5 && ship.boosting && gap > -32;
          plan.acceleration = (level.launch + i + (boosting || launchBoost ? 30 : 0))*spec.accelMult;
          plan.lane = lane;
          plan.boosting = boosting;
        }
      },
    };
  },
} satisfies GameFeature;
