import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.wallDamage = enabled; },
} satisfies GameFeature;
