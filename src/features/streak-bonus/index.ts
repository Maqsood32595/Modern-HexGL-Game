import type { GameFeature } from '../../contracts/feature';
export default {
  mount({snap,on,award}) {
    let last = -1, lap = -1, total = 0, chain = 0;
    on('pickups.changed',({kind,padId}) => {
      if (kind !== 'speed' || (snap.endless && snap.rules.dodgeMode)) return;
      const index = Number(padId.split('-').at(-1));
      const next = snap.lap === lap ? index === last+1 :
        snap.lap === lap+1 && last === total-1 && index === 0;
      chain = next ? chain+1 : 1;
      last = index;
      total = snap.pickups.speedPads;
      lap = snap.lap;
      if (chain % 5 === 0) award(snap.rules.coinRates?.[snap.difficulty].streak ?? 10);
    });
    return { reset() { last = lap = -1; total = chain = 0; } };
  },
} satisfies GameFeature;
