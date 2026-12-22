import type { Scene } from 'three';
import type { CellContext } from '../contracts/kernel';
import { baseRules, type GameFeature, type ActiveFeature } from '../contracts/feature';
import { STARTER_CRAFT, fleet, raceSpec } from '../config/gameConfig';
import { features, sliceEnabled } from './SliceSwitches';

const modules = import.meta.glob<GameFeature>('../features/*/index.ts', { eager: true, import: 'default' });

export class FeatureHost {
  scene?: Scene;
  private active: ActiveFeature[] = [];
  private subscriptions: (() => void)[] = [];
  private lifecycle: (() => void)[] = [];

  start(ctx: CellContext): void {
    const sync = () => this.configure(ctx);
    this.lifecycle.push(
      ctx.events.on('slice.changed', sync),
      ctx.events.on('setup.changed', sync),
      ctx.events.on('race.reset', () => { for (const f of this.active) f.reset?.(); }),
    );
    sync();
  }

  private configure(ctx: CellContext): void {
    this.unmount();
    const prefs = ctx.session.getSaveData().slices;
    const snap = ctx.snapshots.current;
    const previous=snap.rules;
    snap.rules = baseRules();
    for (const [file, spec] of Object.entries(features)) {
      const implementation = modules[file.replace('feature.manifest.json','index.ts')];
      if (!implementation) throw Error('Missing implementation for ' + spec.id);
      const enabled = sliceEnabled(prefs,spec.id);
      implementation.configure?.(snap.rules,enabled);
      if (!enabled || !implementation.mount) continue;
      const instance = implementation.mount({
        snap, session:ctx.session, commands:ctx.commands, scene: this.scene, hud: typeof document !== 'undefined' ? ctx.rootElement : undefined,
        emit: (key, data) => ctx.events.emit(key, data),
        on: (key, handler) => {
          const off = ctx.events.on(key, handler);
          this.subscriptions.push(off);
          return off;
        },
        reducedMotion: () => ctx.session.getSaveData().settings.reducedMotion,
        sample: d => ctx.snapshots.getTrackSampler()!(d),
        award: amount => {
          if (snap.phase !== 'RACING' || !Number.isSafeInteger(amount) || amount <= 0 ||
              !sliceEnabled(prefs,'coinProgression')) return;
          ctx.session.updateSaveData(d => { d.credits += amount; });
          // Bank immediately. Finish bonuses are computed separately.
          snap.pickupCoins += amount;
          ctx.events.emit('pickup.paid',{amount, source:spec.id});
        },
      });
      if (instance) this.active.push(instance);
    }
    if(!fleet(snap.rules).some(c=>c.id===snap.craftId)){
      snap.craftId=STARTER_CRAFT;
      snap.ship.shield=snap.previousShip.shield=raceSpec(snap).shieldCapacity;
      ctx.session.updateSaveData(save=>{save.selectedCraftId=snap.craftId;});
      ctx.events.emit('craft.selected',{craftId:snap.craftId,unlocked:true});
    }
    if(previous.widen!==snap.rules.widen||previous.landmarks!==snap.rules.landmarks||previous.frontier!==snap.rules.frontier) ctx.events.emit('course.changed',{});
  }

  step(dt: number): void { for (const f of this.active) f.step?.(dt); }
  afterStep(dt:number): void { for (const f of this.active) f.afterStep?.(dt); }
  frame(dt: number): void { for (const f of this.active) f.frame?.(dt); }

  private unmount(): void {
    for (const off of this.subscriptions.splice(0)) off();
    for (const f of this.active.splice(0)) f.dispose?.();
  }

  dispose(): void {
    for (const off of this.lifecycle.splice(0)) off();
    this.unmount();
    this.scene = undefined;
  }
}
