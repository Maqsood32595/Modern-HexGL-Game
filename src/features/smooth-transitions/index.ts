import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules,enabled) {rules.smoothTransitions=enabled;},
} satisfies GameFeature;
