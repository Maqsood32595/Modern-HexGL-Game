import type { GameFeature } from '../../contracts/feature';

export default {
  configure(rules, enabled) { rules.padRepair = enabled; },
} satisfies GameFeature;
