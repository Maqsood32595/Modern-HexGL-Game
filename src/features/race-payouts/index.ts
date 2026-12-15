import type { GameFeature } from '../../contracts/feature';
export default {
  mount({snap,on,award}) {
    on('pickups.changed',({kind}) => {
      if (!snap.endless) award(snap.rules.coinRates?.[snap.difficulty][kind] ?? (kind === 'speed' ? 5 : 3));
    });
  },
} satisfies GameFeature;
