import type { GameFeature } from '../../contracts/feature';

import * as T from 'three';
export function copyHull(source:T.Object3D,material:T.Material){
  // Geometry stays shared with the live craft. The replay owns only its tint.
  const hull=source.clone(true);
  hull.traverse(node=>{
    if(node instanceof T.Mesh){
      node.material=material;
      node.castShadow=false;
    }
  });
  return hull;
}
export default {
  configure(rules,enabled){if(enabled)rules.ghostHull=copyHull;},
} satisfies GameFeature;
