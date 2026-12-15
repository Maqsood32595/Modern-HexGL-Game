import type { GameFeature } from '../../contracts/feature';
// Internal difficulty keys retain compatibility with older garage saves.
export default {
  configure(rules,enabled) {
    rules.coinRates=enabled ? {
      normal:{ finish:12, podium:[15,8,4],  clean:4, speed:1, health:1, streak:2, reach:2.15 },
      hard:  { finish:16, podium:[20,11,6], clean:6, speed:2, health:1, streak:3, reach:1.9 },
      expert:{ finish:20, podium:[25,14,8], clean:8, speed:2, health:2, streak:4, reach:1.65 },
    } : undefined;
  },
} satisfies GameFeature;
