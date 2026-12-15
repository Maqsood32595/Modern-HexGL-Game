import { TRACK_CATALOG } from '../config/trackLayoutConfig';
import type { RaceSnapshot, TrackId } from '../contracts/simulation';

export interface Pad {
  kind: 'speed' | 'health';
  offset: number;
  fraction: number;
  id: string;
}
const circuits = new Map<TrackId, Pad[]>();
for (const track of TRACK_CATALOG) {
  const pads: Pad[] = [
    ...track.boostPadFractions.map((p,i) => ({...p,kind:'speed' as const,id:'pad-'+track.id+'-'+i})),
    ...track.repairPadFractions.map((p,i) => ({...p,kind:'health' as const,id:'repair-'+track.id+'-'+i})),
  ];
  circuits.set(track.id, pads.sort((a,b) => a.fraction - b.fraction));
}
export function circuitPads(id: TrackId): readonly Pad[] { return circuits.get(id)!; }

export function warningRange(speed: number): number {
  return Math.max(150, speed*.9);
}

// Distance along the current spline. Don't point through a corner or back to
// the first pad of a circuit that will be replaced at the line.
export function upcoming(snap: RaceSnapshot, pad: Pad): number {
  const remaining = pad.fraction*snap.trackLength - snap.ship.distance%snap.trackLength;
  if (remaining >= 0 || snap.endless || snap.lap >= snap.totalLaps) return remaining;
  return snap.trackLength + remaining;
}
