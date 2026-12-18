import type { GameFeature } from '../../contracts/feature';

import * as T from 'three';
import { drivePanel,heading } from '../../shared/drivePanel';
import { getTrackConfig } from '../../config/trackLayoutConfig';
import { DIFFICULTY_PROFILES } from '../../config/gameConfig';

export function playback(trace:number[],ms:number,length:number){
  if(ms>=trace[128]!)return;
  let i=0;
  while(i<126&&ms>trace[i+2]!)i+=2;
  const f=(ms-trace[i]!)/(trace[i+2]!-trace[i]!);
  return {distance:(i/2+f)*length/64,offset:((1-f)*trace[i+1]!+f*trace[i+3]!)/100};
}
const time=(ms:number)=>(ms/1000).toFixed(2)+' s';

export default {
  configure(rules,enabled){rules.solo=enabled;},
  mount({snap,scene,hud,session,commands,on,sample,emit}){
    const key=()=>snap.trackId+'/'+snap.difficulty;
    const record=()=>session.getSaveData().ghosts?.[key()];
    const ui=drivePanel(hud,'trial','Time trial',panel=>{
      const best=record();
      panel.innerHTML=heading('Time trial')+'<p>'+getTrackConfig(snap.trackId).name+' · '+DIFFICULTY_PROFILES[snap.difficulty].label+
        '</p><p>One lap. No traffic. '+(best?'Beat your ghost. Your best time is '+time(best[128]!)+'.':'Finish to save your first ghost.')+
        '</p><button class="row go" data-testid="trial-start">Start lap ›</button>';
      panel.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{panel.close();commands.dispatch('app.startRace',{solo:true});};
    });
    const note=hud?.ownerDocument.createElement('div');
    if(note){note.className='event-note';hud?.querySelector('[data-testid="res-subtitle"]')?.after(note);}
    let trace:number[]=[];
    let best:number[]|undefined;
    const geo=new T.ConeGeometry(1.9,5.4,4).rotateX(Math.PI/2).scale(1,.28,1);
    const material=new T.MeshBasicMaterial({color:0x51ffff,transparent:true,opacity:.32,depthWrite:false});
    const ghost=new T.Group();
    const marker=new T.Mesh(geo,material);
    let lastHull:T.Object3D|undefined;
    ghost.add(marker);
    ghost.visible=false;
    scene?.add(ghost);
    const right=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3(),basis=new T.Matrix4();
    on('race.finished',()=>{
      if(!snap.solo||trace.length!==128)return;
      const ms=Math.round(snap.elapsedTimeSec*1000);
      trace.push(ms,Math.round(snap.ship.lateralOffset*100));
      const faster=(!best||best[128]!>ms)&&ms<=3600000;
      if(faster){
        session.updateSaveData(save=>{(save.ghosts??={})[key()]=trace;});
        emit('progress.saved',{});
      }
      if(note)note.textContent=faster?'New best · '+time(ms):best?'Best · '+time(best[128]!):'Lap complete';
    });
    return {
      reset(){best=snap.solo?record():undefined;trace=[0,0];note?.replaceChildren();ghost.visible=false;},
      afterStep(){
        if(!snap.solo||trace.length>=128)return;
        if(snap.ship.distance>=trace.length/128*snap.trackLength)
          trace.push(Math.round(snap.elapsedTimeSec*1000),Math.round(snap.ship.lateralOffset*100));
      },
      frame(){
        const state=snap.phase==='RACING'&&best?playback(best,snap.elapsedTimeSec*1000,snap.trackLength):undefined;
        ghost.visible=!!state;
        if(!state)return;
        if(snap.rules.ghostHull){
          const source=scene?.getObjectByName('pilot-model')?.children.find(o=>o.visible);
          if(source&&source!==lastHull){
            ghost.clear();
            ghost.add(snap.rules.ghostHull(source,material));
            lastHull=source;
          }
        }
        const s=sample(state.distance);
        right.copy(s.binormal).negate();up.copy(s.normal);forward.copy(s.tangent);
        ghost.position.copy(s.position).addScaledVector(right,-state.offset).addScaledVector(up,1.26);
        ghost.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,forward));
      },
      dispose(){ui?.dispose();note?.remove();ghost.removeFromParent();geo.dispose();material.dispose();},
    };
  },
} satisfies GameFeature;
