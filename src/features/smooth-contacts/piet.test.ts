import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Smooth impacts enabled=%s', async enabled => {
  await trial('smooth-contacts',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.smoothContact).toBe(enabled);
    if (!snap.rules.shipContact) return;
    let hits=0;
    kernel.events.on('ship.contact',()=>hits++);
    const r=snap.rivals[0]!;
    Object.assign(snap.ship,{speed:90,lateralOffset:.02});
    Object.assign(r,{distance:1,speed:90,lateralOffset:0});
    const before=snap.ship.lateralOffset;
    kernel.stepSimulation();
    expect(hits).toBe(1);
    const jump=Math.abs(snap.ship.lateralOffset-before);
    if (!enabled) { expect(jump).toBeGreaterThan(1); return; }
    expect(jump).toBeLessThan(.12);
    for(let i=0;i<24;i++){
      kernel.stepSimulation();
      expect(Math.abs(snap.ship.lateralOffset-snap.previousShip.lateralOffset)).toBeLessThan(.25);
      expect(Math.abs(r.lateralOffset-r.previous!.offset)).toBeLessThan(.21);
      expect(Math.abs(r.bank-r.previous!.bank)).toBeLessThan(.08);
    }
    expect(hits).toBe(1);
    expect(Math.abs(r.lateralOffset-snap.ship.lateralOffset)).toBeGreaterThan(3);
  });
});
