import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';
import { passingLine } from './index';
it.each([true,false])('shares width across collisions and deck (%s)',async enabled=>{
  await trial('passing-lanes',enabled,({kernel})=>{
    const snap=kernel.snapshots.current, lane=kernel.snapshots.getTrackSampler()!;
    expect(lane(0).halfWidth).toBeCloseTo(enabled?passingLine(TRACK_CATALOG[0]!)[0]!.width:14);
    expect(lane(snap.trackLength-.01).halfWidth).toBeCloseTo(lane(0).halfWidth,2);
    expect(snap.track.halfWidth).toBeCloseTo(lane(0).halfWidth);
  });
});
it('adds passing space on all circuits',()=>{
  for(const cfg of TRACK_CATALOG) {
    const extra=passingLine(cfg).map((v,i)=>v.width-(cfg.controlPoints[i]!.width??cfg.halfWidth));
    expect(Math.min(...extra)).toBeGreaterThan(.6);
    expect(Math.max(...extra)).toBeLessThan(2.31);
  }
});
