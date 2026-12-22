import { sliceEnabled } from '../../../../kernel/SliceSwitches';
import { STARTER_CRAFT, fleet, garageFleet, DIFFICULTY_PROFILES, getCraftSpec } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { CraftId, CraftSpec, DifficultyTier } from '../../../../contracts/simulation';
import { upgradePercent, upgradeValue } from '../../../../shared/upgradeStats';
import manifest from './cell.manifest.json';
import './garage.css';

const DIFF_ORDER: readonly DifficultyTier[] = ['normal', 'hard', 'expert'];
const number = (n:number) => String(n).padStart(2,'0');
const icon = (d:string) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${d}"/></svg>`;
const coin = icon('M12 2 21 7V17L12 22 3 17V7ZM15 9H10L8 15H14');
const locked = icon('M5 10H19V21H5ZM8 10V7a4 4 0 018 0v3m-4 5v2');
const check = icon('M4 12l5 5L20 6');
const zoom = icon('M17 10a7 7 0 11-14 0 7 7 0 0114 0zm-2 5 6 6');
const rotate = icon('M19 6a9 9 0 10.4 11M19 2v5h-5');

export const garageMarkup = `
  <section class="hangar hidden" data-testid="screen-garage" aria-label="Ship garage">
    <header class="bay-head">
      <button type="button" data-testid="btn-close-garage" aria-label="Back to main menu">${icon('M20 12H4m7-7-7 7 7 7')} BACK</button>
      <h2>GARAGE</h2>
      <span class="balance">${coin} <strong data-testid="garage-credits">0</strong> COINS</span>
    </header>
    <div class="bay-showcase" data-testid="garage-viewport" aria-label="Drag to rotate, scroll or pinch to zoom">
      <img class="still-ship" alt="" draggable="false"/>
      <div class="bay-tools">
        <span class="drag-help">${icon('M4 9A9 4 0 1018 8m-12-3-3 4 5 1')} DRAG TO ROTATE</span>
        <button type="button" data-view="out" aria-label="Zoom out">${zoom}−</button>
        <button type="button" data-view="in" aria-label="Zoom in">${zoom}+</button>
        <button type="button" data-view="reset" aria-label="Reset rotation and zoom">${rotate}</button>
      </div>
      <span class="bay-loading" role="status"></span>
    </div>
    <div class="bay-details">
      <div class="bay-sheet" data-testid="garage-sheet" aria-live="polite"></div>
      <button class="buy" type="button" data-testid="garage-action"></button>
      <span class="bay-hint" role="status"></span>
    </div>
    <nav aria-label="Choose a ship to inspect" class="fleet" data-testid="garage-grid"></nav>
  </section>`;

const slots = [1,0,2,6] as const;
function specs(c:CraftSpec,parts:readonly number[]) {
  return slots.map(slot=>slot===6 ? c.shieldCapacity : upgradeValue(c,slot,parts[slot]??0));
}

export class GarageHangarChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private root!: HTMLElement;
  private viewport!: HTMLElement;
  private current = 0;
  private readonly cleanup: (() => void)[] = [];
  private pointers = new Map<number, {x:number; y:number}>();
  private observer?: ResizeObserver;
  private ready = false;
  isOpen = false;

  init(context: CellContext): void { this.ctx = context; }

  cycleDifficulty(): void {
    const cur = this.ctx.snapshots.current.difficulty;
    const idx = Math.max(0, DIFF_ORDER.indexOf(cur));
    const next = DIFF_ORDER[(idx + 1) % DIFF_ORDER.length]!;
    this.ctx.commands.dispatch('app.selectDifficulty', { difficulty: next });
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }

  attach(root: HTMLElement): void {
    this.root = root;
    this.viewport = this.el('.bay-showcase');
    const observe = () => {
      if (!this.isOpen) return;
      const {left,top,width,height} = this.viewport.getBoundingClientRect();
      this.ctx.events.emit('garage.viewport',{left,top,width,height});
      this.centerPreviewCard();
    };
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(observe);
      this.observer.observe(this.viewport);
    }
    const press = (ev: MouseEvent) => {
      const btn = (ev.target as Element).closest('button');
      if (!btn || btn.disabled) return;
      const { index, view, testid } = btn.dataset;
      if (index !== undefined) this.inspect(Number(index));
      if (view === 'reset') this.ctx.events.emit('garage.orbit',{reset:true});
      if (view === 'in' || view === 'out') this.ctx.events.emit('garage.orbit',{zoom:view === 'in' ? 1.17 : 1/1.17});
      if (testid === 'garage-action') {
        const craftId = this.catalog[this.current]!.id;
        const owned = this.owns(craftId);
        this.ctx.commands.dispatch(owned ? 'app.selectCraft' : 'app.unlockCraft', {craftId});
        this.refresh();
      }
      if (testid === 'btn-close-garage') this.close();
    };
    const down = (ev: PointerEvent) => {
      if (this.root.classList.contains('still') || (ev.target as Element).closest('button, label, input')) return;
      this.viewport.setPointerCapture(ev.pointerId);
      this.pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
    };
    const move = (ev: PointerEvent) => {
      const last = this.pointers.get(ev.pointerId);
      if (!last) return;
      const x = ev.clientX, y = ev.clientY;
      const other = Array.from(this.pointers.values()).find(p=>p!==last);
      if (other) {
        const prev = Math.max(10, Math.hypot(last.x-other.x,last.y-other.y));
        this.ctx.events.emit('garage.orbit',{zoom:Math.hypot(x-other.x,y-other.y)/prev});
      } else {
        this.ctx.events.emit('garage.orbit',{yaw:(x-last.x)*.011,pitch:(y-last.y)*.006});
      }
      this.pointers.set(ev.pointerId,{x,y});
    };
    const up = (ev: PointerEvent) => { this.pointers.delete(ev.pointerId); };
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault();
      this.ctx.events.emit('garage.orbit',{zoom:Math.exp(-ev.deltaY*.001)});
    };
    root.addEventListener('click',press);
    this.viewport.addEventListener('pointerdown',down);
    this.viewport.addEventListener('pointermove',move);
    this.viewport.addEventListener('lostpointercapture',up);
    this.viewport.addEventListener('wheel',wheel,{passive:false});
    this.cleanup.push(
      () => root.removeEventListener('click',press),
      () => this.viewport.removeEventListener('pointerdown',down),
      () => this.viewport.removeEventListener('pointermove',move),
      () => this.viewport.removeEventListener('lostpointercapture',up),
      () => this.viewport.removeEventListener('wheel',wheel),
      this.ctx.events.on('progress.saved',()=>{if(this.isOpen)this.refresh();}),
      this.ctx.events.on('garage.model',({craftId,ready}) => {
        if (!this.isOpen || this.catalog[this.current]!.id !== craftId) return;
        this.ready = ready;
        this.el('.bay-loading').textContent = ready ? '' : 'Preview unavailable';
        this.refresh();
      }),
    );
  }

  private get catalog(){return garageFleet(this.ctx.snapshots.current.rules, sliceEnabled(this.ctx.session.getSaveData().slices,'tierOrder'));}

  open(): void {
    this.isOpen = true;
    this.ctx.rootElement.querySelector<HTMLElement>('[data-testid="screen-menu"]')!.inert = true;
    this.root.classList.remove('hidden');
    const still = !sliceEnabled(this.ctx.session.getSaveData().slices, 'garage3d');
    this.root.classList.toggle('still', still);
    this.viewport.setAttribute('aria-label', still ? 'Ship preview' : 'Drag to rotate, scroll or pinch to zoom');
    this.el('[data-testid="btn-close-garage"]').focus();
    this.inspect(this.catalog.findIndex(c=>c.id === this.ctx.snapshots.current.craftId));
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.pointers.clear();
    this.root.classList.add('hidden');
    this.ctx.events.emit('garage.preview',{craftId:null});
    const menu = this.ctx.rootElement.querySelector<HTMLElement>('[data-testid="screen-menu"]')!;
    menu.inert = false;
    menu.querySelector<HTMLElement>('[data-testid="btn-open-garage"]')!.focus();
  }

  key(event: KeyboardEvent): void {
    const direction = event.code === 'ArrowLeft' ? -1 : event.code === 'ArrowRight' ? 1 : 0;
    if (direction) {
      event.preventDefault();
      this.inspect(this.current + direction);
      this.el('.fleet [aria-pressed="true"]').focus();
    } else if (event.code === 'Escape') {
      event.preventDefault();
      const workshop=this.root.querySelector<HTMLButtonElement>('[data-testid="btn-workshop"][aria-expanded="true"]');
      if(workshop)workshop.click();
      else this.close();
    }
  }

  private inspect(index:number): void {
    this.current = (index+this.catalog.length)%this.catalog.length;
    const selected = this.catalog[this.current]!;
    if (this.root.classList.contains('still')) {
      const image = this.el<HTMLImageElement>('.still-ship');
      image.src = './assets/ships/' + selected.id + '.webp';
      image.alt = selected.name;
    }
    this.ready = false;
    this.el('.bay-loading').textContent = 'Loading ship…';
    this.refresh();
    this.ctx.events.emit('garage.preview',{craftId:this.catalog[this.current]!.id});
  }

  private owns(id:CraftId): boolean {
    return this.ctx.session.getSaveData().unlockedCrafts?.includes(id) ?? id === STARTER_CRAFT;
  }

  private centerPreviewCard(): void {
    const grid=this.el('.fleet');
    if(grid.scrollWidth<=grid.clientWidth)return;
    const card=grid.querySelector<HTMLElement>('[aria-pressed="true"]');
    if(!card)return;
    const bounds=grid.getBoundingClientRect(),item=card.getBoundingClientRect();
    grid.scrollLeft+=item.left-bounds.left-(bounds.width-item.width)/2;
  }

  private refresh(): void {
    const save = this.ctx.session.getSaveData();
    const equipped = getCraftSpec(this.ctx.snapshots.current.craftId);
    const selected = this.catalog[this.current]!;
    const owned = this.owns(selected.id);
    const active = equipped === selected;
    const missing = selected.unlockCost - save.credits;
    this.el('[data-testid="garage-credits"]').textContent = save.credits.toLocaleString('en-US');
    const tiers = fleet(this.ctx.snapshots.current.rules);
    const grid = this.el('.fleet');
    const order = this.catalog.map(c=>c.id).join(',');
    if (grid.dataset.order !== order) {
      grid.dataset.order = order;
      grid.style.setProperty('--slots',String(this.catalog.length));
      grid.innerHTML = this.catalog.map((c,i)=>`
        <button class="craft-card" data-index="${i}" data-testid="craft-btn-${c.id}" type="button">
          <span class="tier">${number(tiers.indexOf(c)+1)}</span>
          <img alt="" src="./assets/ships/${c.id}.webp" draggable="false"/>
          <span class="ship-name">${c.name}</span>
          <span class="ownership"></span>
        </button>`).join('');
    }
    grid.querySelectorAll('.craft-card').forEach((btn,i)=>{
      const c = this.catalog[i]!;
      btn.setAttribute('aria-pressed',String(this.current===i));
      btn.querySelector('.ownership')!.innerHTML = c===equipped ? check + '<b>EQUIPPED</b>' : this.owns(c.id) ? check : locked;
    });
    const shop = sliceEnabled(save.slices, 'coinProgression');
    const upgrades = sliceEnabled(save.slices, 'tierBonuses');
    const enabled=sliceEnabled(save.slices,'workshop');
    const parts=enabled ? save.parts?.[selected.id]??[] : [];
    const baseline = specs(upgrades ? equipped : tiers[0]!,enabled?save.parts?.[equipped.id]??[]:[]);
    this.centerPreviewCard();
    const toggle=this.root.querySelector<HTMLButtonElement>('[data-testid="btn-workshop"]');
    if(toggle){
      toggle.disabled=!active||!this.ready;
      toggle.title=active?'Upgrade this ship':'Equip this ship to upgrade it';
    }
    const labels = ['Top speed','Acceleration','Steering','Shield'];
    const units = ['km/h','m/s²','m/s','HP'];
    this.el('.bay-sheet').innerHTML = `
      <div class="bay-tier">TIER ${number(tiers.indexOf(selected)+1)} <i></i> ${upgrades ? selected.className : 'STARTER STATS'}</div>
      <h3 data-testid="garage-name">${selected.name}</h3>
      <p>${selected.description}</p>
      <div class="stats">${specs(upgrades ? selected : tiers[0]!,parts).map((value,i)=>{
        const level=parts[slots[i]!]??0;
        const pct=upgradePercent(level);
        const protection=slots[i]===6 && level ? ' · −'+upgradeValue(selected,6,level)+'% damage' : '';
        const delta = Math.round((value-baseline[i]!)*10)/10;
        return `<div class="spec">
          <div>${labels[i]} <b class="tune-pct">${pct}%</b> <strong>${value} <small>${units[i]}${protection}</small></strong>
          ${delta ? `<span class="${delta > 0 ? 'gain' : 'loss'}">${delta > 0 ? '+' : ''}${delta}</span>` : ''}</div>
          <div class="rail" role="meter" aria-label="${labels[i]} upgrade" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" data-testid="tune-${slots[i]}"><i style="width:${pct}%"></i></div>
        </div>`;
      }).join('')}</div>`;
    const action = this.el<HTMLButtonElement>('.buy');
    action.disabled = !this.ready || active || (!owned && (!shop || missing > 0));
    action.innerHTML = active ? check + ' EQUIPPED' : owned ? 'EQUIP SHIP' :
      `${missing>0 ? locked : ''} UNLOCK ${coin} ${selected.unlockCost.toLocaleString('en-US')}`;
    this.el('.bay-hint').textContent = !owned && !shop ? 'Enable coin purchases in Settings' : !owned && missing > 0 ? `Earn ${missing.toLocaleString('en-US')} more coins to unlock`
      : active ? 'Ready for the next race' : owned ? 'Equip to use the Workshop' : 'Unlock permanently with race coins';
  }

  dispose(): void {
    this.observer?.disconnect();
    for (const off of this.cleanup.splice(0)) off();
  }

  syncMenuLabels(): void {
    const snap = this.ctx.snapshots.current;
    const craft = getCraftSpec(snap.craftId);
    const diff = DIFFICULTY_PROFILES[snap.difficulty];
    const craftEl = this.ctx.rootElement.querySelector('[data-testid="menu-craft-name"]');
    if (craftEl) craftEl.textContent = `${craft.name} · ${craft.className}`;
    const diffBtn = this.ctx.rootElement.querySelector('[data-testid="btn-diff-cycle"]');
    if (diffBtn) diffBtn.textContent = `CLASS: ${diff.label}`;
  }
}
