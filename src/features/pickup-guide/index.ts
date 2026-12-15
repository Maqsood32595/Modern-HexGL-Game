import type { GameFeature } from '../../contracts/feature';
import { circuitPads, upcoming, warningRange } from '../../shared/pickups';
import type { RaceSnapshot } from '../../contracts/simulation';
import './guide.css';

export function nextGuide(snap:RaceSnapshot) {
  if (snap.phase !== 'RACING' || (snap.endless && snap.rules.dodgeMode)) return;
  let nearest = warningRange(snap.ship.speed);
  let next;
  for (const pad of circuitPads(snap.trackId)) {
    const d = upcoming(snap,pad);
    if (d < 0 || d > nearest) continue;
    nearest = d;
    next = pad;
  }
  if (!next) return;
  const lane = next.offset < -2 ? 'LEFT' : next.offset > 2 ? 'RIGHT' : 'CENTER';
  const label = next.kind === 'speed' ? 'SPEED' : 'HEALTH';
  return {label, lane, distance:Math.ceil(nearest/5)*5};
}

export default {
  mount({snap,hud}) {
    if (!hud) return;
    const el = hud.ownerDocument.createElement('div');
    el.className = 'pad-guide';
    el.dataset.testid = 'pad-guide';
    el.hidden = true;
    hud.append(el);
    return {
      frame() {
        const next = nextGuide(snap);
        el.hidden = !next;
        if (next) {
          const text = next.label+'   ·   '+next.lane+'   '+next.distance+' M';
          if (el.textContent !== text) {
            el.textContent = text;
            el.dataset.kind = next.label;
          }
        }
      },
      dispose() { el.remove(); },
    };
  },
} satisfies GameFeature;
