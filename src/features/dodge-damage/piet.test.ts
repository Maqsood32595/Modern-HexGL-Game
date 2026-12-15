import { expect, it } from 'vitest';
import { trial } from '../../../tests/piet/featureTwin';

it.each([true,false])('Dodge shield damage enabled=%s', async enabled => {
  await trial('dodge-damage',enabled,({kernel}) => {
    const snap = kernel.snapshots.current;
    expect(snap.rules.trafficDamage).toBe(enabled ? 10 : 0);
  },true);
});
