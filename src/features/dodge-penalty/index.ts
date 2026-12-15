import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules,enabled) { rules.dodgePenalty = enabled ? 1 : 0; },
} satisfies GameFeature;
