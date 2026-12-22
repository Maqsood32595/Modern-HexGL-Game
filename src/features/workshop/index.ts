import type { GameFeature } from '../../contracts/feature';

import type { SaveData,CraftId } from '../../contracts/simulation';
import { STARTER_CRAFT } from '../../config/gameConfig';
import { workshopDrawer } from './drawer';
import { sliceEnabled } from '../../kernel/SliceSwitches';

export const costs=[55,140,310];

export function install(save:SaveData,id:CraftId,i:number,quoted:number){
  if(!sliceEnabled(save.slices,'coinProgression')||
    (id!==STARTER_CRAFT&&!save.unlockedCrafts?.includes(id))||
    !Number.isInteger(i)||i<0||i>=8)return false;
  const parts=save.parts?.[id]??Array<number>(8).fill(0);
  const level=parts[i]??0, cost=costs[level];
  if(cost===undefined||cost!==quoted||save.credits<cost)return false;
  save.credits-=cost;
  parts[i]=level+1;
  (save.parts??={})[id]=parts;
  return true;
}

export default {
  mount(ctx){
    const {snap,session,on}=ctx;
    const equip=()=>{snap.rules.parts=session.getSaveData().parts?.[snap.craftId]??[];};
    on('craft.selected',equip);
    equip();
    on('storage.loaded',equip);
    const ui=workshopDrawer(ctx,costs,install,equip);
    return {reset:equip,dispose(){ui?.dispose();}};
  },
} satisfies GameFeature;
