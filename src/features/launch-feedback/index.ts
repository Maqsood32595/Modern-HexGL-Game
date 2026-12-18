import type { GameFeature } from '../../contracts/feature';

import type { RaceSnapshot } from '../../contracts/simulation';
const counters=['Quick race','Career','Time trial','Collection','Dodge','First pickup','30 seconds','Finished','Crashed','Retry','Bought a ship'] as const;
type Counter=typeof counters[number];
export function bucket(s:RaceSnapshot):Counter {
  return s.endless?(s.rules.dodgeMode?'Dodge':'Collection'):s.solo?'Time trial':s.career!==undefined?'Career':'Quick race';
}
export function counts(raw:unknown){
  const safe:Record<string,number>={};
  for(const key of counters){
    const n=(raw as Record<string,unknown>|null)?.[key];
    safe[key]=typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:0;
  }
  return safe;
}
export default {
  mount({hud,session,snap,on}){
    const setup=session.getSaveData().setup??'A';
    const key='slipvolt.playtest.'+setup;
    const doc=hud?.ownerDocument;
    let data=counts(null);
    try{data=counts(JSON.parse(doc?.defaultView?.localStorage.getItem(key)??'null'));}catch{/* Private contexts can still count this session. */}
    const panel=doc?.createElement('details');
    if(panel)hud?.querySelector('.general-settings')?.append(panel);
    const draw=()=>{
      if(!panel)return;
      panel.dataset.testid='playtest-counts';
      panel.innerHTML='<summary>Playtest totals · Setup '+setup+'</summary><p>On this browser only</p>'+
        counters.map(name=>name+' '+data[name]).join(' · ')+'<br><button type="button" class="btn-secondary">Clear totals</button>';
      panel.querySelector('button')!.onclick=()=>{data=counts(null);save();};
    };
    function save(){
      try{doc?.defaultView?.localStorage.setItem(key,JSON.stringify(data));}catch{/* Storage may be disabled. */}
      draw();
    }
    const inc=(name:Counter)=>{data[name]=(data[name]??0)+1;save();};
    draw();
    let reached=false,picked=false;
    on('race.started',()=>inc(bucket(snap)));
    on('race.finished',()=>inc('Finished'));
    on('race.crashed',()=>inc('Crashed'));
    on('race.reset',e=>{if(e.reason==='restart')inc('Retry');});
    on('craft.unlocked',()=>inc('Bought a ship'));
    on('pickups.changed',()=>{if(!picked){inc('First pickup');picked=true;}});
    return {
      reset(){reached=picked=false;},
      afterStep(){if(!reached&&snap.elapsedTimeSec>=30){reached=true;inc('30 seconds');}},
      dispose(){panel?.remove();},
    };
  },
} satisfies GameFeature;
