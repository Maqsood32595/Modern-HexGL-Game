import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import { colored, markerBatch } from '../../shared/markerGeometry';
import { circuitPads } from '../../shared/pickups';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';

// Pick gaps in three sections of each layout, far enough from pad triggers.
const routes = new Map(TRACK_CATALOG.map(track => {
  const pads = circuitPads(track.id);
  const route = [0, .34, .68].flatMap((fraction, group) => {
    const i = pads.findIndex(p => p.fraction >= fraction);
    const a = pads[i]!, b = pads[i+1]!;
    return [-16,0,16].map(delta => ({
      fraction:(a.fraction+b.fraction)/2, offset:group===0 ? 0 : group===1 ? -5 : 5, delta,
    }));
  });
  return [track.id, route];
}));

export default {
  mount({snap,scene,sample,award,reducedMotion}) {
    const coins = scene && markerBatch([
      colored(new T.CylinderGeometry(.91,.91,.24,20).rotateX(Math.PI/2),0xf5a410),
      colored(new T.TorusGeometry(.84,.115,6,24),0xffeb76),
      colored(new T.BoxGeometry(.46,1,.31).rotateZ(-.35),0xfff9ad),
    ],9);
    if (coins) {
      coins.mesh.name = 'Flying coins';
      scene!.add(coins.mesh);
    }

    return {
      step() {
        const reach = snap.rules.coinRates?.[snap.difficulty].reach ?? 2.6;
        const start = (snap.endless ? 0 : snap.lap-1) * snap.trackLength;
        for (const token of routes.get(snap.trackId)!) {
          const d = start + token.fraction*snap.trackLength + token.delta;
          if (snap.previousShip.distance < d && d <= snap.ship.distance &&
              Math.abs(snap.ship.lateralOffset - token.offset) <= reach) award(1);
        }
      },
      frame() {
        if (!coins) return;
        let n = 0;
        if (snap.phase === 'RACING' || snap.phase === 'PAUSED') {
          for (const token of routes.get(snap.trackId)!) {
            const d = token.fraction*snap.trackLength + token.delta;
            const ahead = d - snap.ship.distance%snap.trackLength;
            if (ahead > 0 && ahead < 165) {
              const yaw = reducedMotion() ? 0 : snap.elapsedTimeSec*2.4 + token.delta*.04;
              coins.place(n++,sample(d),token.offset,1.8,1.18,yaw);
            }
          }
        }
        coins.show(n);
      },
      dispose() { coins?.dispose(); },
    };
  },
} satisfies GameFeature;
