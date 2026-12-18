import type { GameFeature } from '../../contracts/feature';

export default {
  mount({snap,on,hud}) {
    let energy=0, blocked=0;
    const ahead=new Set<number>();
    const meter=hud?.ownerDocument.createElement('div');
    if (meter) {
      meter.style.cssText='font:700 10px/15px system-ui;letter-spacing:1px;color:#ffdc89';
      hud?.querySelector('[data-testid="boost-bar"]')?.parentElement?.after(meter);
    }
    const clear=()=>{energy=0; snap.rules.overdrive=0; ahead.clear();};
    const breakChain=()=>{clear();blocked=1;};
    const add=(points:number)=>{
      if (snap.phase!=='RACING'||blocked>0||snap.rules.overdrive>0||snap.wallContact) return;
      energy+=points;
      if(energy>=100) {energy=0;snap.rules.overdrive=2;}
    };
    on('collision.started',breakChain);
    on('ship.contact',breakChain);
    on('track.boostPad',()=>add(25));
    on('traffic.dodged',()=>add(16));
    return {
      reset(){clear();blocked=0;},
      afterStep(dt){
        blocked=Math.max(0,blocked-dt);
        snap.rules.overdrive=Math.max(0,snap.rules.overdrive-dt);
        if(snap.ship.drafting||snap.ship.drifting) add(14*dt);
        if(snap.endless) return;
        for (const r of snap.rivals){
          const gap=r.distance-snap.ship.distance;
          if (gap>8 && gap<35) ahead.add(r.id);
          if (gap< -7 && ahead.delete(r.id) && gap> -10) add(32);
        }
      },
      frame(){
        if(!meter) return;
        const value=snap.rules.overdrive>0?'OVERDRIVE  '+snap.rules.overdrive.toFixed(1)+'s':'OVERDRIVE  '+Math.floor(energy)+'%';
        if(meter.textContent!==value) meter.textContent=value;
      },
      dispose(){meter?.remove();clear();},
    };
  },
} satisfies GameFeature;
