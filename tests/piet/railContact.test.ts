import { describe, expect, it } from 'vitest';
import { WallSparksCell } from '../../src/cells/renderer-vfx-cell/children/wall-sparks-cell';
import { makeHeadlessKernel } from '../integration/memoryTwin';

describe('PIET | wall contact', () => {
  it('places ship sparks on the hull seam independently of rail effects',async () => {
    const {kernel} = makeHeadlessKernel();
    const sparks = new WallSparksCell();
    try {
      await kernel.boot();
      sparks.init({...kernel, fixedStepHz:120, rootElement:{} as HTMLElement, canvasElement:{} as HTMLCanvasElement});
      kernel.commands.dispatch('app.setSlice',{id:'wallSparks', enabled:false});
      kernel.commands.dispatch('app.startRace',{});
      for (let i=0;i<360;i++) kernel.stepSimulation();
      const snap = kernel.snapshots.current;
      const s = kernel.snapshots.getTrackSampler()!(50);
      for (const enabled of [false,true]) {
        snap.rules.shipSparks = enabled;
        kernel.events.emit('ship.contact',{offset:2, distance:50, side:1, impulse:15});
        sparks.update(s,1/60);
        expect(sparks.mesh.visible).toBe(enabled);
      }
      const origins = sparks.mesh.geometry.getAttribute('origin');
      const b = s.binormal;
      for (let i=0; i<sparks.mesh.geometry.instanceCount; i++) {
        const distance = (origins.getX(i)-s.position.x)*b.x + (origins.getY(i)-s.position.y)*b.y +
          (origins.getZ(i)-s.position.z)*b.z;
        expect(distance).toBeCloseTo(2,3);
      }
      sparks.update(s,.4);
      expect(sparks.mesh.visible).toBe(false);
    } finally { sparks.dispose(); kernel.dispose(); }
  });

  it.each([-1, 1] as const)('emits from rail %i, stays bounded during scrapes and clears on release', async side => {
    const {kernel} = makeHeadlessKernel();
    const sparks = new WallSparksCell();
    try {
      await kernel.boot();
      sparks.init({...kernel, fixedStepHz:120, rootElement:{} as HTMLElement, canvasElement:{} as HTMLCanvasElement});
      const snap = kernel.snapshots.current;
      kernel.commands.dispatch('app.startRace',{endless:true});
      for (let i=0; i<360; i++) kernel.stepSimulation();
      snap.ship.speed = 95;
      const s = snap.track;
      const geometry = sparks.mesh.geometry;
      const origins = geometry.getAttribute('origin');
      const velocities = geometry.getAttribute('velocity');
      kernel.events.emit('collision.started',{side,impulse:14});
      sparks.update(s,1/60);
      expect(sparks.mesh.visible).toBe(true);
      expect(geometry.instanceCount).toBeGreaterThan(30);
      const b = s.binormal;
      for (let k=0; k<geometry.instanceCount; k++) {
        const offset = (origins.getX(k)-s.position.x)*b.x +
          (origins.getY(k)-s.position.y)*b.y + (origins.getZ(k)-s.position.z)*b.z;
        expect(offset*side).toBeCloseTo(s.halfWidth-.18,0);
        const drift = velocities.getX(k)*b.x + velocities.getY(k)*b.y + velocities.getZ(k)*b.z;
        expect(drift*side).toBeLessThan(0);
      }
      snap.wallContact = true;
      snap.ship.lateralOffset = side * (s.halfWidth - 1.55);
      for (let i=0;i<600;i++) sparks.update(s,1/60);
      expect(geometry.instanceCount).toBe(origins.count);
      expect(geometry.getAttribute('origin')).toBe(origins);
      snap.wallContact = false;
      for (let i=0;i<40;i++) sparks.update(s,1/60);
      expect(sparks.mesh.visible).toBe(false);
      kernel.commands.dispatch('app.returnToMenu',{});
      kernel.commands.dispatch('app.setSlice',{id:'wallSparks',enabled:false});
      kernel.commands.dispatch('app.startRace',{endless:true});
      for (let i=0;i<360;i++) kernel.stepSimulation();
      kernel.events.emit('collision.started',{side,impulse:14});
      sparks.update(s,1/60);
      expect(sparks.mesh.visible).toBe(false);
    } finally {
      sparks.dispose();
      kernel.dispose();
    }
  });
});
