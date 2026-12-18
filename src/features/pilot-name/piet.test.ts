import { expect, it } from 'vitest';

import { pilotName } from './index';
import { createDefaultSaveData } from '../../kernel/SessionStore';
import { trial } from '../../../tests/piet/featureTwin';
it('uses the title for generated callsigns and blank player names',()=>{
  const d=createDefaultSaveData();
  expect(pilotName(d)).toBeUndefined();
  expect(pilotName({...d,pilotNamed:true,callsign:'   '})).toBeUndefined();
  expect(pilotName({...d,pilotNamed:true,callsign:'ACE-01'})).toBe('ACE-01');
});
it.each([true,false])('updates the pilot lettering on change (%s)',async enabled=>{
  await trial('pilot-name',enabled,({kernel})=>{
    kernel.session.updateSaveData(d=>{d.pilotNamed=true;d.callsign='ORBIT';});
    kernel.events.emit('leaderboard.updated',{count:0});
    expect(kernel.snapshots.current.rules.hullName).toBe(enabled?'ORBIT':undefined);
  });
});
