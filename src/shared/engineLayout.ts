import type { CraftId } from '../contracts/simulation';

// Engine exits relative to the center of a 6.4-unit normalized hull.
export function engineLayout(id: CraftId) {
  if (id==='dart'||id==='ray'||id==='talon'){
    const x=id==='dart'?.92:id==='ray'?1.49:1.19;
    return {offsets:[-x,x],y:id==='ray'?-.245:id==='dart'?-.54:-.154,z:-3.16};
  }
  if (id === 'feisar' || id === 'halo-gt') {
    return { offsets: [0], y: id === 'halo-gt' ? -.03 : -.15, z: -3.12 };
  }
  return { offsets: [-.62, .62], y: -.15, z: id === 'hex-mk1f' ? -3.16 : -2.71 };
}
