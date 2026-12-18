import type { GameFeature } from '../../contracts/feature';

import type { RaceSnapshot } from '../../contracts/simulation';
import { raceSpec } from '../../config/gameConfig';

const limit={normal:.14,hard:.22,expert:.30};
const impact={normal:.20,hard:.30,expert:.40};

export function damageLoss(s:RaceSnapshot,capacity:number){
  if(s.endless||capacity<=0)return 0;
  const missing=1-Math.max(0,Math.min(1,s.ship.shield/capacity));
  // A full shield absorbs minor scrapes. Damage builds smoothly and
  // has the greatest effect on performance around half shield.
  return missing*missing*(3-2*missing)*limit[s.difficulty];
}

export default {
  configure(rules,enabled){if(enabled)rules.damageLoss=damageLoss;},
  mount({snap,on,emit,hud}){
    const meter=hud?.ownerDocument.createElement('div');
    if(meter){
      meter.hidden=true;meter.dataset.testid='damage-speed';
      meter.style.cssText='color:#ffb479;font:700 10px/15px system-ui;white-space:nowrap';
      hud?.querySelector('[data-testid="shield-bar"]')?.parentElement?.after(meter);
    }
    // The contact slice emits once for each impact.
    on('ship.contact',({impulse})=>{
      if(!snap.rules.shipContact||snap.endless||snap.solo||snap.phase!=='RACING'||impulse<=0)return;
      const armour=1-(snap.rules.parts[6]??0)*.06;
      const before=snap.ship.shield;
      snap.ship.shield=Math.max(0,before-Math.max(1,Math.round(impulse*impact[snap.difficulty]*armour)));
      emit('shield.changed',{shield:snap.ship.shield,delta:snap.ship.shield-before});
      if(snap.ship.shield===0){
        snap.crashReason='SHIELD_DEPLETED';
        emit('race.crashed',{reason:snap.crashReason,elapsedTimeSec:snap.elapsedTimeSec});
      }
    });
    return {
      reset(){if(meter)meter.hidden=true;},
      frame(){
        if(!meter)return;
        const loss=damageLoss(snap,raceSpec(snap).shieldCapacity);
        meter.hidden=loss<=0||snap.phase!=='RACING';
        if(!meter.hidden){
          const text=loss<.01?'SPEED LOSS <1%':'TOP SPEED −'+Math.round(loss*100)+'%';
          if(meter.textContent!==text)meter.textContent=text;
        }
      },
      dispose(){meter?.remove();},
    };
  },
} satisfies GameFeature;
