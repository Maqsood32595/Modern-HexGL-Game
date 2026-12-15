import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.steeringAssist = enabled; },
} satisfies GameFeature;
