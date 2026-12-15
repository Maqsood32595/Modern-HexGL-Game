import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';
import { buildMarkers } from './index';
import { circuitPads, upcoming, warningRange } from '../../shared/pickups';

it.each([true,false])('Floating markers enabled=%s', async enabled => {
  await trial('floating-markers',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    const pad = circuitPads(snap.trackId)[0]!;
    snap.ship.distance = pad.fraction*snap.trackLength - 150;
    expect(upcoming(snap,pad)).toBeCloseTo(150);
    expect(warningRange(100)).toBe(150);
    expect(warningRange(230)).toBeGreaterThanOrEqual(207);
    const markers = buildMarkers();
    for (const marker of Object.values(markers)) {
      marker.place(0,snap.track,pad.offset,4,2);
      marker.show(enabled ? 1 : 0);
      expect(marker.mesh.visible).toBe(enabled);
      expect(marker.mesh.geometry.getAttribute('color').count).toBeGreaterThan(50);
      marker.dispose();
    }
  });
});
