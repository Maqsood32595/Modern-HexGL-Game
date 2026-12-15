import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import { circuitPads, upcoming, warningRange } from '../../shared/pickups';
import { colored, markerBatch } from '../../shared/markerGeometry';

export function buildMarkers() {
  const chevrons:T.BufferGeometry[] = [];
  for (const y of [-.55,.55]) for (const side of [-1,1]) {
    const bar = new T.BoxGeometry(1.72,.52,.32).rotateZ(-side*.51).translate(side*.67,y,0);
    chevrons.push(colored(bar, y < 0 ? 0x23c9ff : 0xacfbff));
  }
  return {
    speed: markerBatch(chevrons,16),
    health: markerBatch([
      colored(new T.TorusGeometry(1.45,.17,6,24),0x14fc90),
      colored(new T.BoxGeometry(1.9,.65,.3),0x84ffac),
      colored(new T.BoxGeometry(.65,1.9,.3),0x84ffac),
    ],16),
  };
}

export default {
  mount({snap,scene,sample,reducedMotion}) {
    if (!scene) return;
    const {speed,health} = buildMarkers();
    scene.add(speed.mesh,health.mesh);
    return {
      frame() {
        let boosts=0, repairs=0;
        if (snap.phase === 'RACING' || snap.phase === 'PAUSED' || snap.phase === 'COUNTDOWN') {
          const range = warningRange(snap.ship.speed);
          const bob = reducedMotion() ? 0 : .18*Math.sin(snap.elapsedTimeSec*4);
          for (const pad of circuitPads(snap.trackId)) {
            const d = upcoming(snap,pad);
            if (d <= 4 || d > range) continue;
            const s = sample(pad.fraction*snap.trackLength);
            const scale = Math.min(2.1, .65+d*.012) * Math.min(1,(d-4)/16);
            const height = 1.65 + 1.65*scale + bob;
            if (pad.kind === 'speed') speed.place(boosts++,s,pad.offset,height,scale);
            else health.place(repairs++,s,pad.offset,height,scale);
          }
        }
        speed.show(boosts);
        health.show(repairs);
      },
      dispose() { speed.dispose(); health.dispose(); },
    };
  },
} satisfies GameFeature;
