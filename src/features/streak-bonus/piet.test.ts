import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Five in a row enabled=%s', async enabled => {
  await trial('streak-bonus',enabled,({kernel,trackCell}) => {
    const snap = kernel.snapshots.current;
    const pads = trackCell.getBoostPads();
    for (const i of [0,1,3,4,5,6,7]) {
      expect(snap.pickupCoins).toBe(0);
      kernel.events.emit('pickups.changed',{kind:'speed',padId:pads[i]!.id});
    }
    expect(snap.pickupCoins).toBe(enabled ? (snap.rules.coinRates ? 2 : 10) : 0);
    kernel.commands.dispatch('app.restartRace',{});
    expect(snap.pickupCoins).toBe(0);
  });
});
