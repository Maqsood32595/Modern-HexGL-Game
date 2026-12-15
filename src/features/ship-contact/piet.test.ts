import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Ship contact enabled=%s', async enabled => {
  await trial('ship-contact',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.shipContact).toBe(enabled);
    const r = snap.rivals[0]!;
    let hits = 0;
    kernel.events.on('ship.contact', hit => {
      hits++;
      expect(Math.abs(hit.offset)).toBeLessThan(1);
      expect(hit.impulse).toBeGreaterThan(4);
    });
    snap.ship.speed = 100;
    Object.assign(r,{speed:70,distance:1,lateralOffset:1});
    kernel.stepSimulation();
    expect(hits).toBe(enabled ? 1 : 0);
    if (!enabled) return;
    expect(snap.ship.speed).toBeLessThan(98);
    expect(r.speed).toBeLessThan(70);
    expect(snap.ship.lateralVelocity).toBeLessThan(0);
    expect(r.lateralOffset - snap.ship.lateralOffset).toBeGreaterThan(1);
    if (!snap.rules.smoothContact) expect(r.lateralOffset - snap.ship.lateralOffset).toBeGreaterThan(3.6);
    for (let i=0;i<10;i++) kernel.stepSimulation();
    expect(hits).toBe(1);
  });
});
