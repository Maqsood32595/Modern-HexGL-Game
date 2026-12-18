import type { FeatureContext, GameFeature } from '../../src/contracts/feature';
import { makeHeadlessKernel } from '../integration/memoryTwin';

// Isolated, real clock, controller, track and session. No disk save or UI.
export async function trial(id: string, enabled: boolean,
  check: (twin: ReturnType<typeof makeHeadlessKernel>) => void, endless = false) {
  const twin = makeHeadlessKernel();
  const { kernel } = twin;
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.setSlice', {id,enabled});
    if (kernel.session.getSaveData().slices?.[id] !== enabled) throw Error('Unregistered switch ' + id);
    kernel.commands.dispatch('app.startRace', {endless});
    for (let i=0;i<360;i++) kernel.stepSimulation();
    check(twin);
  } finally { kernel.dispose(); }
}

// Exercise a visual slice in isolation without a browser or real frame timer.
export function overlay(kernel: ReturnType<typeof makeHeadlessKernel>['kernel'], feature:GameFeature, enabled:boolean) {
  const elements = new Set<HTMLElement>();
  const hud = {
    ownerDocument: { createElement: () => {
      const node = {style:{},dataset:{},remove:()=>elements.delete(node)} as unknown as HTMLElement;
      return node;
    }},
    append: (node:HTMLElement) => elements.add(node),
  } as unknown as HTMLElement;
  const context:FeatureContext = {
    session:kernel.session,commands:kernel.commands,snap:kernel.snapshots.current, hud, reducedMotion:()=>false,
    on:(key,fn)=>kernel.events.on(key,fn), emit:(key,data)=>kernel.events.emit(key,data),
    sample:d=>kernel.snapshots.getTrackSampler()!(d),
    award:()=>{ throw Error('Overlay must not mint rewards'); },
  };
  const active = enabled ? feature.mount?.(context) : undefined;
  return {
    elements,
    draw() { active?.frame?.(1/60); return [...elements][0]; },
    dispose() { active?.dispose?.(); },
  };
}
