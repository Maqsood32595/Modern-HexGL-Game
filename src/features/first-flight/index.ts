import type { GameFeature } from '../../contracts/feature';

import type { RaceSnapshot,SaveData } from '../../contracts/simulation';
export function tip(s:RaceSnapshot,d:Readonly<SaveData>){
  if(s.solo)return 'One lap. Beat your best time.';
  if(s.endless&&s.rules.dodgeMode)return s.rules.dodgePenalty?'Clean pass +1 · Hit −1':'Pass without touching another ship.';
  if(s.endless)return 'Collect speed and repair pads. Keep going.';
  if(s.career!==undefined){
    const event=s.rules.event?.(s.career,d,s.rules);
    if(event?.description)return (event.place===1?'Win':'Top '+event.place)+' · '+event.description;
  }
  return s.rules.padBoost?'Fly over a speed pad to go faster.':'Pass all three ships to win.';
}

export default {
  mount({hud,snap,on,session}){
    if(!hud)return;
    const el=hud.ownerDocument.createElement('div');
    el.dataset.testid='countdown-tip';
    el.style.cssText='position:absolute;top:62%;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;padding:8px 16px;text-align:center;pointer-events:none;background:#061329df;border-bottom:2px solid #39e5ff;color:white;font:700 clamp(14px,2.3dvh,20px)/1.45 Barlow,sans-serif';
    el.hidden=true;
    hud.append(el);
    on('phase.changed',({to})=>{
      el.hidden=to!=='COUNTDOWN';
      if(el.hidden)return;
      el.textContent=tip(snap,session.getSaveData());
      const guide=el.ownerDocument.createElement('div');
      guide.style.cssText='color:#98e8ff;font-size:.85em';
      guide.textContent=el.ownerDocument.defaultView?.matchMedia('(pointer: coarse)').matches?
        'Hold the arrows to steer. Hold boost for speed.':'A / D to steer · Hold Space to boost';
      el.append(guide);
    });
    return {dispose(){el.remove();}};
  },
} satisfies GameFeature;
