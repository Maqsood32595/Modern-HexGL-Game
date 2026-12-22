import type { FeatureContext } from '../../contracts/feature';
import type { CraftId, SaveData } from '../../contracts/simulation';
import { STARTER_CRAFT, getCraftSpec } from '../../config/gameConfig';
import { sliceEnabled } from '../../kernel/SliceSwitches';
import { upgradePercent, upgradeValue } from '../../shared/upgradeStats';
import './drawer.css';

const parts=[
  ['Thrusters','Acceleration','m/s²','Reach full speed sooner.','M3 7l9-5 9 5v5H3ZM6 17v-2m6 7v-7m6 4v-4'],
  ['Engine','Top speed','km/h','Go faster on the straights.','M3 18a10 10 0 1118 0M12 14l6-7m-13 7h2m10 0h2'],
  ['Fins','Steering','m/s','Move between lanes faster.','M3 19 10 4l2 15zm11 0 6-13 1 13z'],
  ['Pad amplifier','Pad boost','s','Keep the speed from each pad for longer.','M4 11l8-7 8 7M4 19l8-7 8 7'],
  ['Boost tank','Boost used','/s','Use less fuel while boosting.','M7 5h10v16H7zM10 2h4M13 8l-3 5h4l-3 5'],
  ['Slipstream','Boost gained','/s','Recharge faster behind a rival.','M3 6h10a2 2 0 10-2-2M3 12h16a2 2 0 10-2-2M3 18h10a2 2 0 11-2 2'],
  ['Hull armour','Damage blocked','%','Lose less shield when you hit a wall or ship.','M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM12 6v12'],
  ['Repair kit','Shield restored','HP','Restore more shield on each repair pad.','M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
] as const;

function icon(d:string){
  return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" fill="none"><path d="'+d+'"/></svg>';
}

type Install=(save:SaveData,id:CraftId,part:number,price:number)=>boolean;

export function workshopDrawer(ctx:FeatureContext,prices:readonly number[],install:Install,equip:()=>void){
  const {hud,snap,session,on,emit}=ctx;
  const bay=hud?.querySelector<HTMLElement>('.hangar');
  if(!bay)return;
  const doc=bay.ownerDocument;
  const toggle=doc.createElement('button');
  toggle.type='button';
  toggle.dataset.testid='btn-workshop';
  toggle.className='shop-toggle';
  toggle.setAttribute('aria-controls','ship-workshop');
  toggle.setAttribute('aria-expanded','false');
  toggle.innerHTML=icon('M15 3a6 6 0 00-6 8L3 17a3 3 0 004 4l6-6a6 6 0 008-7l-4 4-5-5 4-4z')+' WORKSHOP';
  bay.querySelector('.bay-head h2')!.after(toggle);
  const list=doc.createElement('aside');
  list.id='ship-workshop';
  list.dataset.testid='workshop-panel';
  list.className='part-list';
  list.setAttribute('aria-label','Ship parts');
  list.innerHTML='<div class="part-list-head">UPGRADES<button type="button" aria-label="Close workshop" data-testid="close-workshop">×</button></div>'+
    '<div class="part-scroll">'+parts.map(([name,,,,path],i)=>
      '<button type="button" class="part-row" data-testid="part-'+i+'">'+icon(path)+
      '<span>'+name+'</span><b></b></button>').join('')+'</div>';
  const detail=doc.createElement('section');
  detail.className='part-detail';
  detail.dataset.testid='part-details';
  detail.setAttribute('aria-live','polite');
  bay.querySelector('.bay-showcase')!.before(list);
  bay.querySelector('.bay-details')!.after(detail);
  const badge=doc.createElement('span');
  badge.className='part-badge';
  badge.dataset.testid='part-badge';
  bay.querySelector('.bay-showcase')!.append(badge);
  let slot=0,open=false,preview=false;
  let lookingAt:CraftId|null=null;
  const rows=Array.from(list.querySelectorAll<HTMLButtonElement>('.part-row'));
  function close(){
    if(!open)return;
    open=preview=false;
    bay!.classList.remove('shop-open');
    toggle.setAttribute('aria-expanded','false');
    badge.textContent='';
    emit('garage.fitting',null);
    if(!bay!.classList.contains('hidden'))toggle.focus();
  }
  function draw(installed=false){
    const save=session.getSaveData();
    const id=snap.craftId;
    const ship=getCraftSpec(id);
    const hull=snap.tierBonuses?ship:getCraftSpec(STARTER_CRAFT);
    const level=snap.rules.parts[slot]??0;
    const cost=prices[level];
    const allowed=sliceEnabled(save.slices,'coinProgression');
    const [name,stat,unit,hint]=parts[slot]!;
    rows.forEach((row,i)=>{
      const n=snap.rules.parts[i]??0;
      row.setAttribute('aria-pressed',String(i===slot));
      row.querySelector('b')!.textContent=n+'/3';
      row.style.setProperty('--filled',100*n/3+'%');
    });
    const canShow=!!snap.rules.fittings && !bay!.classList.contains('still') && !!cost;
    preview=canShow&&preview&&!installed;
    const action=!cost?'MAX LEVEL': 'UPGRADE <span>'+icon('M12 2 21 7V17L12 22 3 17V7ZM15 9H10L8 15H14')+cost+'</span>';
    const message=installed?name+' installed · '+level+'/3':!cost?'Fully upgraded':
      !allowed?'Enable coin purchases in Settings':save.credits<cost?'Earn '+(cost-save.credits)+' more coins':'Upgrade '+ship.name;
    const next=cost?level+1:level;
    const pct=upgradePercent(level);
    detail.innerHTML='<div class="bay-tier">'+ship.name+' <i></i> '+level+'/3</div>'+
      '<h3>'+name+'</h3><p>'+hint+'</p>'+
      '<div class="tune-data"><strong>'+stat+'</strong> <span>'+unit+'</span></div>'+
      '<div class="part-values">'+upgradeValue(hull,slot,level)+(cost?' <span>→</span> <b>'+upgradeValue(hull,slot,next)+'</b>':'')+'</div>'+
      '<div class="tune-data"><strong>Upgrade</strong> <span>'+pct+'%'+(cost?' → '+upgradePercent(next)+'%':'')+'</span></div>'+
      '<div class="rail"><i style="width:'+pct+'%"></i></div>'+
      (canShow?'<button type="button" data-testid="preview-part" class="part-preview" aria-pressed="'+preview+'">'+(preview?'SHOW INSTALLED':'PREVIEW UPGRADE')+'</button>':'')+
      '<button type="button" data-testid="install-part" class="buy">'+action+'</button>'+
      '<span class="bay-hint" role="status">'+message+'</span>';
    const buy=detail.querySelector<HTMLButtonElement>('.buy')!;
    buy.disabled=!cost||save.credits<cost||!allowed;
    buy.setAttribute('aria-label',cost?'Upgrade '+name+' for '+cost+' coins':'Fully upgraded');
    buy.onclick=()=>{
      if(!open||snap.phase!=='MENU'||id!==snap.craftId||lookingAt!==id||!cost||buy.disabled)return;
      let purchased=false;
      session.updateSaveData(d=>{purchased=install(d,id,slot,cost);});
      equip();
      if(purchased)emit('progress.saved',{});
      draw(purchased);
      rows[slot]!.focus({preventScroll:true});
    };
    const view=detail.querySelector<HTMLButtonElement>('.part-preview');
    if(view)view.onclick=()=>{
      preview=!preview;
      draw();
      detail.querySelector<HTMLButtonElement>('.part-preview')?.focus({preventScroll:true});
    };
    badge.textContent=preview?'PREVIEW · LEVEL '+next:installed?'INSTALLED · LEVEL '+level:'';
    badge.classList.toggle('fitted',installed);
    emit('garage.fitting',{part:slot,preview,installed});
  }
  toggle.onclick=()=>{
    if(open){close();return;}
    if(lookingAt!==snap.craftId || snap.phase!=='MENU')return;
    open=true;
    slot=0;
    bay.classList.add('shop-open');
    toggle.setAttribute('aria-expanded','true');
    list.querySelector('.part-scroll')!.scrollTop=0;
    draw();
  };
  rows.forEach((row,i)=>{row.onclick=()=>{slot=i;preview=true;draw();};});
  list.querySelector('button')!.onclick=close;
  on('garage.preview',({craftId})=>{close();lookingAt=craftId;});
  return {dispose(){close();toggle.remove();list.remove();detail.remove();badge.remove();}};
}
