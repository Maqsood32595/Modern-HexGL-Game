import type { GameFeature } from '../../contracts/feature';
import { coinPayout } from '../../shared/coinPayout';

export default {
  mount({snap,on,award}) {
    const payout=coinPayout(award);
    on('pickups.changed',({kind}) => {
      if (!snap.endless || snap.rules.dodgeMode || snap.phase!=='RACING') return;
      const rates=snap.rules.coinRates?.[snap.difficulty];
      if (rates) payout.pay(rates.coinsPer20Pads);
      else award(kind==='speed' ? 5 : 3);
    });
    return {reset:payout.reset};
  },
} satisfies GameFeature;
