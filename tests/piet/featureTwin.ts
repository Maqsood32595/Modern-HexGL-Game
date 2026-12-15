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
