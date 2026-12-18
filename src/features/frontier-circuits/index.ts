import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules,enabled){rules.frontier=enabled;},
} satisfies GameFeature;
