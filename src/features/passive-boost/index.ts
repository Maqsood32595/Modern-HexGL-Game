import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.boostRegen = enabled; },
} satisfies GameFeature;
