import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.padBoost = enabled; },
} satisfies GameFeature;
