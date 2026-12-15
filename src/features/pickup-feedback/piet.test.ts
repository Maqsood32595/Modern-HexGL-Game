import { expect, it } from 'vitest';
import implementation from './index';
import { overlay, trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Coin feedback enabled=%s', async enabled => {
  await trial('pickup-feedback',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    const view = overlay(kernel,implementation,enabled);
    expect(snap.pickupCoins).toBe(0);
    kernel.events.emit('pickup.paid',{amount:10,source:'test'});
    kernel.events.emit('pickup.paid',{amount:5,source:'test'});
    expect(view.draw()?.textContent).toBe(enabled ? '+15 COINS' : undefined);
    snap.elapsedTimeSec += 1.1;
    expect(view.draw()?.hidden).toBe(enabled || undefined);
    expect(kernel.session.getSaveData().credits).toBe(0);
    view.dispose();
    expect(view.elements.size).toBe(0);
  });
});
