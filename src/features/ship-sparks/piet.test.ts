import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Ship sparks enabled=%s', async enabled => {
  await trial('ship-sparks',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.shipSparks).toBe(enabled);
  });
});
