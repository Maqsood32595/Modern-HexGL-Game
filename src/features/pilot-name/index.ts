import type { GameFeature } from '../../contracts/feature';

import type { SaveData } from '../../contracts/simulation';

export function pilotName(save:Readonly<SaveData>){
  return save.pilotNamed?save.callsign?.trim()||undefined:undefined;
}
export default {
  mount({snap,session,on}){
    const refresh=()=>{snap.rules.hullName=pilotName(session.getSaveData());};
    refresh();
    on('leaderboard.updated',refresh);
    return {reset:refresh};
  },
} satisfies GameFeature;
