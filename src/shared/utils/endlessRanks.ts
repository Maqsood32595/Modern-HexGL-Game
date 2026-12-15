import type { EndlessEntry } from '../../contracts/simulation';

// Endless has no target total. Speed pickups lead, health breaks ties.
export function compareEndless(a: EndlessEntry, b: EndlessEntry): number {
  return b.speed - a.speed || b.health - a.health;
}
