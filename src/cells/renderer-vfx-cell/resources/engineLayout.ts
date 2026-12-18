import type { CraftId } from '../../../contracts/simulation';

// Engine exits relative to the center of a 6.4-unit normalized hull.
export function engineLayout(id: CraftId) {
  if (id==='dart'||id==='ray'||id==='talon'){
    const x=id==='dart'?.76:id==='ray'?1.42:1.16;
    return {offsets:[-x,x],y:id==='ray'?-.185:id==='dart'?-.529:-.316,z:-3.1};
  }
  if (id === 'feisar' || id === 'halo-gt') {
    return { offsets: [0], y: id === 'halo-gt' ? -.04 : -.376, z: -3.12 };
  }
  return { offsets: [-.62, .62], y: -.15, z: id === 'hex-mk1f' ? -3.16 : -2.71 };
}
