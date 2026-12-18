import type { GameFeature } from '../../contracts/feature';
import { coinPayout } from '../../shared/coinPayout';

// Each ship emits traffic.dodged once, only if the player never touched it.
// Score can fall after a hit, so it must never be used as a payout counter.
const coinsPer20Passes={normal:20,hard:21,expert:22};

export default {
  mount({snap,on,award}) {
    const payout=coinPayout(award);
    on('traffic.dodged',()=>{
      if(snap.phase==='RACING' && snap.endless && snap.rules.dodgeMode)
        payout.pay(coinsPer20Passes[snap.difficulty]);
    });
    return { reset:payout.reset };
  },
} satisfies GameFeature;
