import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.drafting = enabled; },
} satisfies GameFeature;
