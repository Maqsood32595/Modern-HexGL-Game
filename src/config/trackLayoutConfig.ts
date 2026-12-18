import type { TrackId, TrackTheme } from '../contracts/simulation';

export interface TrackConfigEntry {
  readonly id: TrackId;
  readonly name: string;
  readonly subtitle: string;
  readonly theme: TrackTheme;
  readonly halfWidth: number;
  readonly checkpointsCount: number;
  readonly barrierHex: number;
  readonly boostHex: number;
  readonly customHaze?:boolean;
  readonly fogHex: number;
  readonly crystalHex: number;
  readonly showCloudSea: boolean;
  readonly controlPoints: readonly { readonly x: number; readonly y: number; readonly z: number; readonly width?: number }[];
  readonly boostPadFractions: readonly { readonly fraction: number; readonly offset: number }[];
  readonly repairPadFractions: readonly { readonly fraction: number; readonly offset: number }[];
}

const core: readonly TrackConfigEntry[] = [
  {
    id: 'cityscape-reborn',
    name: 'Cityscape Reborn',
    subtitle: 'Golden Dawn Megacity',
    theme: 'dawn',
    halfWidth: 13.5,
    checkpointsCount: 6,
    barrierHex: 0x00e5ff,
    boostHex: 0xff8a00,
    fogHex: 0x152540,
    crystalHex: 0x00d9ff,
    showCloudSea: true,
    controlPoints: [
      { x: 0, y: 18, z: 0, width: 14 },
      { x: 0, y: 18, z: 180, width: 14 },
      { x: 55, y: 24, z: 360, width: 13.5 },
      { x: 185, y: 34, z: 470, width: 13.5 },
      { x: 350, y: 42, z: 455, width: 13 },
      { x: 470, y: 38, z: 335, width: 13 },
      { x: 465, y: 26, z: 165, width: 13.5 },
      { x: 355, y: 16, z: 45, width: 13.5 },
      { x: 250, y: 14, z: -70, width: 14 },
      { x: 280, y: 22, z: -245, width: 13 },
      { x: 185, y: 30, z: -380, width: 13 },
      { x: 25, y: 26, z: -395, width: 13.5 },
      { x: -115, y: 16, z: -305, width: 13.5 },
      { x: -135, y: 12, z: -155, width: 14 },
      { x: -55, y: 16, z: -75, width: 14 },
    ],
    boostPadFractions: [
      { fraction: 0.05, offset: 0 },
      { fraction: 0.14, offset: -5.8 },
      { fraction: 0.24, offset: 5.4 },
      { fraction: 0.35, offset: 0 },
      { fraction: 0.45, offset: -5.1 },
      { fraction: 0.56, offset: 0 },
      { fraction: 0.67, offset: 5.6 },
      { fraction: 0.77, offset: -4.6 },
      { fraction: 0.87, offset: 0 },
      { fraction: 0.94, offset: 0 },
    ],
    repairPadFractions: [
      { fraction: 0.29, offset: -5.6 },
      { fraction: 0.71, offset: 5.4 },
    ],
  },
  {
    id: 'fractal-warp-canyon',
    name: 'Fractal Warp Canyon',
    subtitle: 'Obsidian Crystal Cathedral',
    theme: 'warp',
    halfWidth: 12.6,
    checkpointsCount: 6,
    barrierHex: 0x00f0ff,
    boostHex: 0xff7a00,
    fogHex: 0x060d1c,
    crystalHex: 0xff9a1f,
    showCloudSea: false,
    controlPoints: [
      { x: 0, y: 20, z: 0, width: 13 },
      { x: 0, y: 20, z: 195, width: 13 },
      { x: -70, y: 28, z: 380, width: 12.5 },
      { x: -230, y: 40, z: 495, width: 12.2 },
      { x: -410, y: 46, z: 420, width: 12 },
      { x: -465, y: 30, z: 230, width: 12.5 },
      { x: -350, y: 16, z: 95, width: 12.8 },
      { x: -245, y: 12, z: -60, width: 13 },
      { x: -320, y: 24, z: -245, width: 12.4 },
      { x: -220, y: 36, z: -420, width: 12.2 },
      { x: -35, y: 34, z: -435, width: 12.6 },
      { x: 115, y: 22, z: -320, width: 12.8 },
      { x: 140, y: 14, z: -155, width: 13 },
      { x: 60, y: 18, z: -80, width: 13 },
    ],
    boostPadFractions: [
      { fraction: 0.04, offset: 0 },
      { fraction: 0.12, offset: -5.0 },
      { fraction: 0.21, offset: 5.0 },
      { fraction: 0.30, offset: 0 },
      { fraction: 0.39, offset: -4.8 },
      { fraction: 0.49, offset: 0 },
      { fraction: 0.58, offset: 5.0 },
      { fraction: 0.67, offset: -5.0 },
      { fraction: 0.76, offset: 0 },
      { fraction: 0.85, offset: 4.6 },
      { fraction: 0.92, offset: 0 },
      { fraction: 0.96, offset: 0 },
    ],
    repairPadFractions: [
      { fraction: 0.34, offset: 4.8 },
      { fraction: 0.80, offset: -4.8 },
    ],
  },
  {
    id: 'orbital-ring',
    name: 'Orbital Ring',
    subtitle: 'Stratosphere Vertical Drops',
    theme: 'orbital',
    halfWidth: 13.0,
    checkpointsCount: 6,
    barrierHex: 0xa855f7,
    boostHex: 0x00f0ff,
    fogHex: 0x0b1026,
    crystalHex: 0xc084fc,
    showCloudSea: true,
    controlPoints: [
      { x: 0, y: 26, z: 0, width: 13.5 },
      { x: 0, y: 34, z: 220, width: 13.5 },
      { x: 110, y: 62, z: 430, width: 13 },
      { x: 310, y: 74, z: 510, width: 12.8 },
      { x: 495, y: 42, z: 410, width: 13 },
      { x: 525, y: 14, z: 180, width: 13.2 },
      { x: 390, y: 12, z: -40, width: 13.2 },
      { x: 245, y: 28, z: -175, width: 13 },
      { x: 270, y: 58, z: -380, width: 12.8 },
      { x: 115, y: 66, z: -510, width: 12.8 },
      { x: -110, y: 38, z: -440, width: 13 },
      { x: -185, y: 16, z: -240, width: 13.2 },
      { x: -95, y: 20, z: -110, width: 13.5 },
    ],
    boostPadFractions: [
      { fraction: 0.06, offset: 0 },
      { fraction: 0.16, offset: 0 },
      { fraction: 0.27, offset: -5.4 },
      { fraction: 0.37, offset: 5.4 },
      { fraction: 0.48, offset: 0 },
      { fraction: 0.59, offset: 0 },
      { fraction: 0.70, offset: -5.1 },
      { fraction: 0.81, offset: 5.1 },
      { fraction: 0.91, offset: 0 },
    ],
    repairPadFractions: [
      { fraction: 0.42, offset: 0 },
      { fraction: 0.86, offset: -5.1 },
    ],
  },
  {
    id: 'edge-overdrive',
    name: 'Edge Overdrive',
    subtitle: 'Crimson Skyline Switchbacks',
    theme: 'edge',
    halfWidth: 12.2,
    checkpointsCount: 6,
    barrierHex: 0xff3b5c,
    boostHex: 0x00f0ff,
    fogHex: 0x160a1c,
    crystalHex: 0xff6b35,
    showCloudSea: true,
    controlPoints: [
      { x: 0, y: 22, z: 0, width: 12.5 },
      { x: 0, y: 24, z: 205, width: 12.5 },
      { x: 110, y: 46, z: 390, width: 12.0 },
      { x: 275, y: 60, z: 330, width: 11.8 },
      { x: 240, y: 40, z: 140, width: 12.0 },
      { x: 390, y: 20, z: 25, width: 12.0 },
      { x: 520, y: 34, z: -140, width: 11.8 },
      { x: 430, y: 52, z: -345, width: 12.0 },
      { x: 215, y: 42, z: -435, width: 12.2 },
      { x: 30, y: 18, z: -345, width: 12.2 },
      { x: -120, y: 16, z: -225, width: 12.5 },
      { x: -75, y: 20, z: -95, width: 12.5 },
    ],
    boostPadFractions: [
      { fraction: 0.05, offset: 0 },
      { fraction: 0.17, offset: -4.8 },
      { fraction: 0.28, offset: 4.8 },
      { fraction: 0.41, offset: 0 },
      { fraction: 0.53, offset: -4.6 },
      { fraction: 0.65, offset: 4.8 },
      { fraction: 0.78, offset: 0 },
      { fraction: 0.89, offset: -1.8 },
    ],
    repairPadFractions: [
      { fraction: 0.34, offset: 0 },
      { fraction: 0.72, offset: 4.6 },
    ],
  },
] as const;

const expansions=import.meta.glob<readonly TrackConfigEntry[]>('../features/*/circuits.ts',{eager:true,import:'default'});
export const TRACK_CATALOG:readonly TrackConfigEntry[]=[...core,...Object.values(expansions).flat()];
export const circuits=(rules:{frontier:boolean})=>rules.frontier ? TRACK_CATALOG : core;

export const CITYSCAPE_TRACK_LAYOUT = TRACK_CATALOG[0]!;

export function getTrackConfig(id: TrackId): TrackConfigEntry {
  return TRACK_CATALOG.find((t) => t.id === id) ?? TRACK_CATALOG[0]!;
}
