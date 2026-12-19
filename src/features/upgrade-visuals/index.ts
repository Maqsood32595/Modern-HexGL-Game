import type { GameFeature } from '../../contracts/feature';
import { buildParts } from './parts';
export default {
  configure(rules,enabled){ if(enabled)rules.fittings=buildParts; }
} satisfies GameFeature;
