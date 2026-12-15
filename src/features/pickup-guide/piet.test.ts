import { expect, it } from 'vitest';
import implementation from './index';
import { overlay, trial } from '../../../tests/piet/featureTwin';
import { nextGuide } from './index';
import { circuitPads } from '../../shared/pickups';

it.each([true,false])('Approach guide enabled=%s', async enabled => {
  await trial('pickup-guide',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    const view = overlay(kernel,implementation,enabled);
    const pad = circuitPads(snap.trackId)[1]!;
    snap.ship.distance = pad.fraction*snap.trackLength - 119;
    expect(nextGuide(snap)).toEqual({label:'SPEED', lane:'LEFT', distance:120});
    expect(view.draw()?.textContent).toBe(enabled ? 'SPEED   ·   LEFT   120 M' : undefined);
    snap.ship.distance -= 40;
    expect(nextGuide(snap)).toBeUndefined();
    snap.ship.speed = 205;
    expect(nextGuide(snap)?.distance).toBe(160);
    snap.endless = snap.rules.dodgeMode = true;
    expect(nextGuide(snap)).toBeUndefined();
    expect(view.draw()?.hidden).toBe(enabled || undefined);
    view.dispose();
    expect(view.elements.size).toBe(0);
  });
});
