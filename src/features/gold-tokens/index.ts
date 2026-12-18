import type { GameFeature } from '../../contracts/feature';
import * as T from 'three';
import { colored, markerBatch } from '../../shared/markerGeometry';
import { circuitPads, upcoming } from '../../shared/pickups';
import { sliceEnabled } from '../../kernel/SliceSwitches';

// Presentation only. The race, pad and traffic handlers own all payouts.
export default {
  mount({snap,scene,sample,on,session,reducedMotion}) {
    if (!scene) return;
    const prefs=session.getSaveData().slices;
    const showRacePads=sliceEnabled(prefs,'race-payouts');
    const showEndlessPads=sliceEnabled(prefs,'endless-payouts');
    let lastPass=-1;
    on('pickup.paid',({source})=>{
      if(source==='dodge-payouts') lastPass=snap.elapsedTimeSec;
    });
    const coins = markerBatch([
      colored(new T.CylinderGeometry(.91,.91,.24,20).rotateX(Math.PI/2),0xf5a410),
      colored(new T.TorusGeometry(.84,.115,6,24),0xffeb76),
      colored(new T.BoxGeometry(.46,1,.31).rotateZ(-.35),0xfff9ad),
    ],9);
    coins.mesh.name = 'Flying coins';
    scene.add(coins.mesh);
    return {
      reset(){lastPass=-1; coins.show(0);},
      frame() {
        if (snap.phase !== 'RACING' && snap.phase !== 'PAUSED') {
          coins.show(0);
          return;
        }
        const yaw=reducedMotion()?0:snap.elapsedTimeSec*2.4;
        let n=0;
        if(snap.endless && snap.rules.dodgeMode){
          // Show the coin after the pass so it never points at oncoming ships.
          const age=snap.elapsedTimeSec-lastPass;
          if(age>=0 && age<.6){
            const height=3.4+(reducedMotion()?0:age*3);
            const d=(snap.ship.distance+6)%snap.trackLength;
            coins.place(n++,sample(d),snap.ship.lateralOffset,height,.8,yaw);
          }
        }else{
          if(snap.endless?showEndlessPads:showRacePads){
            for(const pad of circuitPads(snap.trackId)){
              const distance=upcoming(snap,pad);
              if(distance<=3 || distance>165 || n===6)continue;
              coins.place(n++,sample(pad.fraction*snap.trackLength),pad.offset,1.32,.85,yaw);
            }
          }
          if(!snap.endless && !snap.solo && snap.lap===snap.totalLaps &&
             snap.totalLaps*snap.trackLength-snap.ship.distance<165){
            // The finish pays in every lane.
            const finish=sample(snap.trackLength-1);
            for(const lane of [-6,0,6])coins.place(n++,finish,lane,2,1.1,yaw);
          }
        }
        coins.show(n);
      },
      dispose(){coins.dispose();},
    };
  },
} satisfies GameFeature;
