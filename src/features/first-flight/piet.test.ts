import { expect, it } from 'vitest';

import { tip } from './index';
import { trial } from '../../../tests/piet/featureTwin';
it('explains the current score rule even when penalties are disabled',async()=>{
  await trial('first-flight',true,({kernel})=>{
    const s=kernel.snapshots.current,d=kernel.session.getSaveData();
    s.rules.dodgeMode=true;s.rules.dodgePenalty=1;
    expect(tip(s,d)).toContain('−1');
    s.rules.dodgePenalty=0;
    expect(tip(s,d)).not.toContain('−1');
  },true);
});
