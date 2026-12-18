import { expect, it } from 'vitest';

import { trial } from '../../../tests/piet/featureTwin';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';
it.each([true,false])('batches each skyline into one mesh (%s)',async enabled=>{
  await trial('course-landmarks',enabled,({kernel})=>{
    const draw=kernel.snapshots.current.rules.landmarks;
    expect(!!draw).toBe(enabled);
    if(!draw)return;
    for(const {id} of TRACK_CATALOG){
      const c=kernel.snapshots.course!(id);
      const mesh=draw(id,Array.from({length:361},(_,i)=>c.sample(i/360*c.length)));
      expect(mesh.count).toBeGreaterThan(20);
      expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      mesh.dispose();
    }
  });
});
