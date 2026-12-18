import type { GameFeature } from '../../contracts/feature';

import type { TrackConfigEntry } from '../../config/trackLayoutConfig';

// Taper the shoulders at bends. The collision and render paths share this profile.
export function passingLine(cfg: TrackConfigEntry) {
  const pts=cfg.controlPoints;
  return pts.map((p,i)=>{
    const prev=pts[(i+pts.length-1)%pts.length]!, next=pts[(i+1)%pts.length]!;
    const ax=p.x-prev.x, az=p.z-prev.z, bx=next.x-p.x, bz=next.z-p.z;
    const dot=(ax*bx+az*bz)/Math.max(1,Math.hypot(ax,az)*Math.hypot(bx,bz));
    return {...p,width:(p.width??cfg.halfWidth)+.65+1.65*Math.max(0,dot)**2};
  });
}
export default {
  configure(rules,enabled) { if(enabled) rules.widen=passingLine; },
} satisfies GameFeature;
