import './names.css';
import type { GameFeature } from '../../contracts/feature';

import type { SaveData } from '../../contracts/simulation';

export function pilotName(save:Readonly<SaveData>){
  return save.pilotNamed?save.callsign?.trim()||undefined:undefined;
}
export default {
  mount({snap,session,on,hud,commands,emit}){
    const tools=hud?.querySelector<HTMLElement>('.bay-tools');
    const field=tools?.ownerDocument.createElement('label');
    const input=tools?.ownerDocument.createElement('input');
    const refresh=()=>{
      snap.rules.hullName=pilotName(session.getSaveData());
      if(input)input.value=snap.rules.hullName??'';
    };
    if(field&&input&&tools){
      field.className='pilot-paint';
      field.textContent='PILOT';
      input.type='text';
      input.dataset.testid='garage-pilot-name';
      input.autocomplete='off';
      input.maxLength=10;
      input.placeholder='Slipvolt Racing';
      input.setAttribute('aria-label','Player name on all ships');
      input.onfocus=()=>emit('garage.orbit',{lettering:true});
      input.oninput=()=>{
        snap.rules.hullName=Array.from(input.value.trim().toUpperCase()).slice(0,10).join('')||undefined;
      };
      // Preview immediately but persist just one change when editing ends.
      input.onchange=()=>commands.dispatch('app.setCallsign',{callsign:input.value});
      input.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing){e.preventDefault();input.blur();}
      };
      field.append(input);
      tools.prepend(field);
    }
    refresh();
    on('storage.loaded',refresh);
    on('leaderboard.updated',refresh);
    return {reset:refresh,dispose(){field?.remove();}};
  },
} satisfies GameFeature;
