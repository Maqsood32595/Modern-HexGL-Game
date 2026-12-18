import type { GameFeature } from '../../contracts/feature';

import type { SaveData,CraftId } from '../../contracts/simulation';
import { drivePanel,heading } from '../../shared/drivePanel';
import { getCraftSpec } from '../../config/gameConfig';
import { sliceEnabled } from '../../kernel/SliceSwitches';

const catalogue=[
  ['Thrusters','4% faster acceleration'],
  ['Engine','1.8% higher top speed'],
  ['Fins','4.5% faster steering'],
  ['Pad amplifier','0.1 seconds more boost per speed pad'],
  ['Boost tank','5% less fuel used while boosting'],
  ['Slipstream','2 more boost units per second when drafting'],
  ['Hull armour','6% less wall damage'],
  ['Repair kit','3 more shield points per repair pad'],
];
const costs=[55,140,310];

export function install(save:SaveData,id:CraftId,i:number,quoted:number){
  if(!sliceEnabled(save.slices,'coinProgression')||
    (id!=='hex-mk1f'&&!save.unlockedCrafts?.includes(id))||
    !Number.isInteger(i)||i<0||i>=catalogue.length)return false;
  const parts=save.parts?.[id]??Array<number>(8).fill(0);
  const level=parts[i]??0, cost=costs[level];
  if(cost===undefined||cost!==quoted||save.credits<cost)return false;
  save.credits-=cost;
  parts[i]=level+1;
  (save.parts??={})[id]=parts;
  return true;
}

export default {
  mount({snap,session,on,emit,hud}){
    const equip=()=>{snap.rules.parts=session.getSaveData().parts?.[snap.craftId]??[];};
    on('craft.selected',equip);
    equip();
    const draw=(panel:HTMLDialogElement)=>{
      const d=session.getSaveData(),id=snap.craftId;
      panel.innerHTML=heading('Workshop')+'<strong>'+getCraftSpec(id).name+' · '+d.credits+
        ' coins</strong><p>Upgrades stay with this ship. Each level adds the amount shown.</p>';
      catalogue.forEach(([name,hint],i)=>{
        const level=d.parts?.[id]?.[i]??0,cost=costs[level];
        const button=panel.ownerDocument.createElement('button');
        button.dataset.testid='part-'+i;
        button.className='row';
        button.disabled=!cost||d.credits<cost||!sliceEnabled(d.slices,'coinProgression');
        button.innerHTML='<span>'+name+' · '+level+'/3<small>'+hint+'</small></span><strong>'+(cost?cost+' coins':'Max')+'</strong>';
        button.onclick=()=>{
          if(snap.phase!=='MENU'||id!==snap.craftId||!cost)return;
          const scroll=panel.scrollTop;
          session.updateSaveData(save=>{install(save,id,i,cost);});
          equip();emit('progress.saved',{});draw(panel);panel.scrollTop=scroll;
        };
        panel.append(button);
      });
    };
    const ui=drivePanel(hud,'workshop','Workshop',draw);
    return {reset:equip,dispose(){ui?.dispose();}};
  },
} satisfies GameFeature;
