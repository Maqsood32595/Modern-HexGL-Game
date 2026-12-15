import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { buildTunnel } from './index';
import { TRACK_CATALOG } from '../../config/trackLayoutConfig';

it.each([true,false])('Transfer tunnel enabled=%s', async enabled => {
  await trial('transition-gate',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    const tunnel=buildTunnel();
    for (const track of TRACK_CATALOG) {
      const curve=kernel.snapshots.course!(track.id);
      tunnel.shape(d=>curve.sample(d));
      const geo=tunnel.mesh.geometry;
      expect(geo.index!.count/3).toBeLessThan(2300);
      expect(Array.from(geo.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
    snap.endless=true;
    snap.ship.distance=0;
    tunnel.draw(snap);
    expect(tunnel.mesh.visible).toBe(false);
    snap.ship.distance=snap.trackLength-5;
    tunnel.draw(snap);
    expect(tunnel.mesh.visible).toBe(true);
    snap.lap++;
    snap.ship.distance=1;
    tunnel.draw(snap);
    expect(tunnel.mesh.visible).toBe(true);
    snap.endless=false;
    tunnel.draw(snap);
    expect(tunnel.mesh.visible).toBe(false);
    tunnel.dispose();
  },true);
});
