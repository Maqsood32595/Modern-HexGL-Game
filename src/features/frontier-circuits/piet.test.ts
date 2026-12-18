import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
import { circuits } from '../../config/trackLayoutConfig';
it.each([true,false])('expands the racing calendar (%s)',async enabled=>{
  await trial('frontier-circuits',enabled,({kernel})=>{
    const tracks=circuits(kernel.snapshots.current.rules);
    expect(tracks.length).toBe(enabled?8:4);
    for(const cfg of tracks) {
      const course=kernel.snapshots.course!(cfg.id);
      expect(course.length).toBeGreaterThan(2000);
      for(const pad of [...cfg.boostPadFractions,...cfg.repairPadFractions])
        expect(Math.abs(pad.offset)).toBeLessThan(course.sample(course.length*pad.fraction).halfWidth-2);
    }
  });
});
