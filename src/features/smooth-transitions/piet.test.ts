import { expect, it } from 'vitest';
import { makeHeadlessKernel } from '../../../tests/integration/memoryTwin';
import { sliceIds } from '../../kernel/SliceSwitches';
import { trial } from '../../../tests/piet/featureTwin';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';

it.each([true,false])('Smooth scene changes enabled=%s', async enabled => {
  await trial('smooth-transitions',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.smoothTransitions).toBe(enabled);
    const course = kernel.snapshots.course!(snap.trackId);
    const first = course.sample(0);
    const sampler = kernel.snapshots.getTrackSampler()!;
    for (const track of TRACK_CATALOG) {
      const next = kernel.snapshots.course!(track.id);
      expect(next.length).toBeGreaterThan(2000);
      expect(kernel.snapshots.course!(track.id)).toBe(next);
      expect(sampler(0)).toEqual(first);
    }
  },true);
});

it.each([false,true])('keeps interpolated travel and camera inputs continuous across four joins, dodge=%s',async dodge=>{
  const {kernel,shipCell}=makeHeadlessKernel();
  try {
    await kernel.boot();
    kernel.commands.dispatch('app.setSlice',{id:'dodge-traffic',enabled:dodge});
    kernel.commands.dispatch('app.startRace',{endless:true});
    const snap=kernel.snapshots.current;
    expect(snap.rules.dodgeMode).toBe(dodge && sliceIds.includes('dodge-traffic'));
    let crossed=0;
    kernel.events.on('endless.advanced',()=>{
      crossed++;
      expect(snap.previousShip.distance).toBeLessThanOrEqual(0);
      expect(snap.ship.distance-snap.previousShip.distance).toBeCloseTo(snap.ship.speed/120,5);
      expect(Math.abs(snap.ship.lateralOffset-snap.previousShip.lateralOffset)).toBeLessThan(.4);
      expect(Math.abs(snap.ship.bank-snap.previousShip.bank)).toBeLessThan(.1);
      expect(snap.phase).toBe('RACING');
    });
    for (let tick=0;tick<23000 && crossed<4;tick++) {
      const ship=snap.ship;
      const slip=Math.max(-9,Math.min(9,snap.track.curvature*ship.speed**2*.043));
      shipCell.setSimulatedInput((slip-3*ship.lateralOffset)/16,tick%600<100);
      kernel.stepSimulation();
    }
    expect(crossed).toBe(4);
  } finally { kernel.dispose(); }
},20000);
