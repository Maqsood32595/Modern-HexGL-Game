import type { GameFeature } from '../../contracts/feature';
export default {
  mount({snap,on}) {
    on('endless.advanced', ({completed}) => {
      if (snap.endless) snap.rules.pace = 1 + Math.min(.18, .03*completed);
    });
    return { reset() { snap.rules.pace = 1; } };
  },
} satisfies GameFeature;
