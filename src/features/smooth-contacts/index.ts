import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules,enabled) { rules.smoothContact=enabled; },
} satisfies GameFeature;
