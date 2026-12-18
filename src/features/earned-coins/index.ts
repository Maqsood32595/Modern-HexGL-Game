import type { GameFeature } from '../../contracts/feature';
// Internal difficulty keys retain compatibility with older garage saves.
export default {
  configure(rules,enabled) {
    rules.coinRates=enabled ? {
      normal:{ finish:15, podium:[15,8,4],  clean:4, coinsPer20Pads:23, streak:2 },
      hard:  { finish:16, podium:[17,9,5],  clean:4, coinsPer20Pads:25, streak:2 },
      expert:{ finish:17, podium:[19,10,6], clean:4, coinsPer20Pads:27, streak:2 },
    } : undefined;
  },
} satisfies GameFeature;
