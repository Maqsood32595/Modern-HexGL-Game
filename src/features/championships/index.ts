import type { GameFeature } from '../../contracts/feature';

import type { SaveData,RaceSnapshot } from '../../contracts/simulation';
import { circuits } from '../../config/trackLayoutConfig';
import { drivePanel,heading } from '../../shared/drivePanel';

const cups=['Rookie','Velocity','Apex','Masters'];
const count=40;
const sum=(save:Readonly<SaveData>)=>save.stars?.reduce((a,b)=>a+b,0)??0;
export function eventAt(i:number,rules:{frontier:boolean}){
  const tracks=circuits(rules),cup=Math.floor(i/10),round=i%10;
  const track=tracks[(round+cup*3+(round===9?3:0))%tracks.length]!;
  const laps=round===9?3:cup===0?1:cup===3?3:2;
  const target=1+cup+Math.floor(round/4);
  const place=round===9?1:cup>=2?2:3;
  const goal=(round+cup)%3;
  return {trackId:track.id,name:track.name,laps,place,target,goal,
    description:goal===0?'Hit '+target+' speed pads':goal===1?'Finish one clean lap':'Collect '+Math.min(laps,target)+' repairs'};
}
export function unlock(i:number,d:Readonly<SaveData>,rules:{frontier:boolean}){
  if(!Number.isInteger(i)||i<0||i>=count||(i>0&&!d.stars?.[i-1]))return;
  return eventAt(i,rules);
}
export function stars(i:number,s:RaceSnapshot,clean:boolean){
  const v=eventAt(i,s.rules);
  const hit=v.goal===0?s.pickups.totalSpeed>=v.target:v.goal===1?clean:s.pickups.totalHealth>=Math.min(v.laps,v.target);
  return 1+Number(s.position<=v.place)+Number(hit);
}

export default {
  configure(rules,enabled){if(enabled)rules.event=unlock;},
  mount({hud,snap,on,emit,session,commands}){
    const read=()=>session.getSaveData();
    let clean=false;
    const start=(i:number)=>commands.dispatch('app.startRace',{career:i});
    const draw=(panel:HTMLDialogElement,tab?:number)=>{
      const d=read();
      const next=Array.from({length:count},(_,i)=>i).find(i=>!d.stars?.[i])??39;
      const cup=tab??Math.floor(next/10);
      panel.innerHTML=heading('Career')+'<strong>'+sum(d)+' / 120 ★</strong><p>Finish to unlock the next race. Earn one star for finishing and one for each goal below.</p>'+
        '<div class="actions">'+cups.map((c,j)=>'<button data-cup="'+j+'" class="'+(cup===j?'picked':'')+'">'+c+'</button>').join('')+'</div>';
      panel.querySelectorAll<HTMLButtonElement>('[data-cup]').forEach(b=>b.onclick=()=>draw(panel,Number(b.dataset.cup)));
      for(let i=cup*10;i<cup*10+10;i++){
        const e=eventAt(i,snap.rules),b=panel.ownerDocument.createElement('button');
        b.className='row'+(i===next?' go':'');b.dataset.testid='event-'+i;
        b.disabled=!unlock(i,d,snap.rules);
        b.innerHTML='<b>'+String(i+1).padStart(2,'0')+'</b><span>'+e.name+' · '+e.laps+(e.laps===1?' lap':' laps')+
          '<small>'+(e.place===1?'Win':'Top '+e.place)+' · '+e.description+'</small></span>'+
          (b.disabled?'Locked':'<strong>'+(d.stars?.[i]?d.stars[i]+' / 3 ★':'Race ›')+'</strong>');
        b.onclick=()=>{panel.close();start(i);};
        panel.append(b);
      }
      panel.scrollTop=0;
    };
    const ui=drivePanel(hud,'career','Career',draw);
    ui?.button.classList.add('gold');
    const note=hud?.ownerDocument.createElement('div');
    if(note){note.className='event-note';hud?.querySelector('[data-testid="res-subtitle"]')?.after(note);}
    on('lap.completed',e=>{if(e.cleanLap)clean=true;});
    on('race.finished',()=>{
      const i=snap.career;
      if(i===undefined)return;
      const n=stars(i,snap,clean);
      session.updateSaveData(save=>{
        const scores=save.stars??=[];
        scores[i]=Math.max(scores[i]??0,n);
      });
      emit('progress.saved',{});
      if(note){
        note.textContent=cups[Math.floor(i/10)]+' · '+n+' / 3 ★  ';
        if(i+1<count){
          const next=note.ownerDocument.createElement('button');
          next.textContent='Next race ›';next.className='btn-secondary';next.dataset.testid='career-next';
          next.onclick=()=>{commands.dispatch('app.returnToMenu',{});start(i+1);};
          note.append(next);
        }else note.append('Career complete');
      }
    });
    return {reset(){clean=false;note?.replaceChildren();},dispose(){ui?.dispose();note?.remove();}};
  },
} satisfies GameFeature;
