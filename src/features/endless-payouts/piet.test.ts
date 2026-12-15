import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Endless pickup coins enabled=%s', async enabled => {
  await trial('endless-payouts',enabled,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    const reward = snap.rules.coinRates ? 2 : 8;
    const wallet = kernel.session.getSaveData();
    for (const pad of [trackCell.getBoostPads()[0]!,trackCell.getRepairPads()[0]!]) {
      snap.ship.distance = pad.distance-.25;
      snap.ship.lateralOffset = pad.lateralOffset;
      snap.ship.speed = 90;
      kernel.stepSimulation();
    }
    expect(snap.pickupCoins).toBe(enabled ? reward : 0);
    expect(wallet.credits).toBe(snap.pickupCoins);
    kernel.commands.dispatch('app.restartRace',{});
    expect(snap.pickupCoins).toBe(0);
    expect(wallet.credits).toBe(enabled ? reward : 0);
  },true);
});
