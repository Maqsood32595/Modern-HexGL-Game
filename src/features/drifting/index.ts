import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.drift = enabled; },
} satisfies GameFeature;
