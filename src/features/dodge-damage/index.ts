import type { GameFeature } from '../../contracts/feature';
export default {
  configure(rules,enabled) { rules.trafficDamage = enabled ? 10 : 0; },
} satisfies GameFeature;
