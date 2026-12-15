import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.nearMiss = enabled; },
} satisfies GameFeature;
