import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules, enabled) { rules.shipSparks = enabled; },
} satisfies GameFeature;
