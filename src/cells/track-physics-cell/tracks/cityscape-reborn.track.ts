import { CITYSCAPE_TRACK_LAYOUT, getTrackConfig } from '../../../config/trackLayoutConfig';
import type { TrackId } from '../../../contracts/simulation';
import type { TrackDefinition } from '../spline/TrackSpline';

export const CITYSCAPE_REBORN_TRACK: TrackDefinition = {
  id: CITYSCAPE_TRACK_LAYOUT.id,
  name: CITYSCAPE_TRACK_LAYOUT.name,
  halfWidth: CITYSCAPE_TRACK_LAYOUT.halfWidth,
  checkpointsCount: CITYSCAPE_TRACK_LAYOUT.checkpointsCount,
  controlPoints: CITYSCAPE_TRACK_LAYOUT.controlPoints,
  boostPadFractions: CITYSCAPE_TRACK_LAYOUT.boostPadFractions,
  repairPadFractions: CITYSCAPE_TRACK_LAYOUT.repairPadFractions,
};

export function toTrackDefinition(trackId: TrackId): TrackDefinition {
  const cfg = getTrackConfig(trackId);
  return {
    id: cfg.id,
    name: cfg.name,
    halfWidth: cfg.halfWidth,
    checkpointsCount: cfg.checkpointsCount,
    controlPoints: cfg.controlPoints,
    boostPadFractions: cfg.boostPadFractions,
    repairPadFractions: cfg.repairPadFractions,
  };
}
