import type { AudioSettings, CraftId, CraftSpec, DifficultyTier, QualityProfile, QualityTier } from '../contracts/simulation';

export const GAMEPLAY_CONFIG = {
  totalLaps: 3,
  countdownSeconds: 3,
  shieldCapacity: 100,
  repairRestoreAmount: 65,
  repairPadRestoreAmount: 24,
  nearMissThresholdDist: 2.2,
  nearMissCooldownSec: 1.1,
  nearMissBasePoints: 150,
  cleanLapBonusCredits: 250,
  finishBaseCredits: 300,
} as const;

export const PHYSICS_CONFIG = {
  fixedStepHz: 120,
  maxSubSteps: 30,
  maxFrameDeltaMs: 250,
  normalMaxSpeed: 100,
  boostMaxSpeed: 145,
  displayedSpeedFactor: 3.6,
  normalAcceleration: 32,
  boostAcceleration: 65,
  brakingDeceleration: 55,
  coastDrag: 8,
  maxBankRad: (28 * Math.PI) / 180,
  maxLateralSpeed: 16,
  steeringResponse: 12,
  boostCapacity: 100,
  boostConsumptionPerSec: 25,
  boostPassiveRegenPerSec: 4.5,
  scrapeShieldDrainPerSec: 34,
  hardImpactImpulseThreshold: 7.5,
  hardImpactShieldPenalty: 14,
  contactCooldownSec: 0.25,
  shipCollisionRadius: 1.55,
  hoverBaseHeight: 1.15,
  hoverBobAmplitude: 0.14,
  hoverBobFrequency: 3.8,
} as const;

export const STARTER_CRAFT = 'feisar' as const satisfies CraftId;
const baseFleet: readonly CraftSpec[] = [
  {
    id: 'hex-mk1f', name: 'HEX MKI-F', className: 'FLAGSHIP',
    glbUrl: './assets/ships/hexmk1f.glb', primaryHex: 0x2674c4, accentHex: 0xff8a00,
    unlockCost: 3750, speedMult: 1.36, accelMult: 1.49, steerMult: 1.47, shieldCapacity: 185,
    description: 'Twin turbines, the fastest launch and the strongest shields in the fleet.',
  },
  {
    id: 'phantom-x1', name: 'PHANTOM X1', className: 'AGILITY CLASS',
    glbUrl: './assets/ships/phantom_x1.glb', primaryHex: 0xf1f5f9, accentHex: 0xff4c29,
    unlockCost: 2950, speedMult: 1.32, accelMult: 1.45, steerMult: 1.43, shieldCapacity: 174,
    description: 'Faster turn-in and a lighter frame for tighter corners.',
  },
  {
    id: 'vortex-s2', name: 'VORTEX S2', className: 'VELOCITY CLASS',
    glbUrl: './assets/ships/vortex_s2.glb', primaryHex: 0xdbeafe, accentHex: 0x00e5ff,
    unlockCost: 2300, speedMult: 1.28, accelMult: 1.39, steerMult: 1.4, shieldCapacity: 166,
    description: 'A split hull with extra thrust to pull out of a drift.',
  },
  {
    id: 'feisar', name: 'FEISAR', className: 'BALANCED CLASS',
    glbUrl: './assets/ships/feisar.glb', primaryHex: 0x7cd4ff, accentHex: 0xff853c,
    unlockCost: 0, speedMult: 1, accelMult: 1, steerMult: 1, shieldCapacity: 100,
    description: 'Steady handling and predictable acceleration for your first flight.',
  },
  {
    id: 'halo-gt', name: 'HALO GT', className: 'RING CLASS',
    glbUrl: './assets/ships/halo_gt.glb', primaryHex: 0xffa82b, accentHex: 0x49ffff,
    unlockCost: 250, speedMult: 1.05, accelMult: 1.09, steerMult: 1.12, shieldCapacity: 110,
    description: 'A single ring drive and swept wings deliver a quicker launch.',
  },
] as const;

const hangars=import.meta.glob<readonly CraftSpec[]>('../features/*/hulls.ts',{eager:true,import:'default'});
// Preserve model identity and save keys across garage layouts. Tier order alone
// determines progression. A display preference never changes the shop price.
const models = [...baseFleet, ...Object.values(hangars).flat()];
const byTier = (a: CraftSpec, b: CraftSpec) => a.unlockCost - b.unlockCost;
const coreByTier = [...baseFleet].sort(byTier);
export const CRAFT_CATALOG: readonly CraftSpec[] = [...models].sort(byTier);
export const fleet = (rules: { expandedFleet:boolean }) => rules.expandedFleet ? CRAFT_CATALOG : coreByTier;
export const garageFleet = (rules: { expandedFleet:boolean }, tierOrder:boolean) =>
  tierOrder ? fleet(rules) : (rules.expandedFleet ? models : baseFleet);

export function raceSpec(snap: { craftId: CraftId; tierBonuses: boolean }): CraftSpec {
  return getCraftSpec(snap.tierBonuses ? snap.craftId : STARTER_CRAFT);
}

export function getCraftSpec(id: CraftId): CraftSpec {
  return CRAFT_CATALOG.find((c) => c.id === id) ?? CRAFT_CATALOG[0]!;
}

export interface DifficultyProfile {
  readonly id: DifficultyTier;
  readonly label: string;
  readonly playerSpeedMult: number;
  readonly rivalSpeedMult: number;
  readonly creditMult: number;
}

export const DIFFICULTY_PROFILES: Record<DifficultyTier, DifficultyProfile> = {
  normal: { id: 'normal', label: 'EASY', playerSpeedMult: 1.0, rivalSpeedMult: 1.0, creditMult: 1.0 },
  hard: { id: 'hard', label: 'MEDIUM', playerSpeedMult: 1.08, rivalSpeedMult: 1.12, creditMult: 1.25 },
  expert: { id: 'expert', label: 'HARD', playerSpeedMult: 1.16, rivalSpeedMult: 1.22, creditMult: 1.6 },
};

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  low: {
    tier: 'low',
    maxDesktopPixelRatio: 1.0,
    maxMobilePixelRatio: 1.0,
    visibleParticles: 80,
    bloomEnabled: false,
    buildingInstances: 235,
    thrusterRibbons: 1,
    dynamicShadows: false,
    speedLines: true,
  },
  medium: {
    tier: 'medium',
    maxDesktopPixelRatio: 1.25,
    maxMobilePixelRatio: 1.1,
    visibleParticles: 220,
    bloomEnabled: true,
    buildingInstances: 300,
    thrusterRibbons: 2,
    dynamicShadows: false,
    speedLines: true,
  },
  high: {
    tier: 'high',
    maxDesktopPixelRatio: 1.5,
    maxMobilePixelRatio: 1.25,
    visibleParticles: 450,
    bloomEnabled: true,
    buildingInstances: 700,
    thrusterRibbons: 3,
    dynamicShadows: false,
    speedLines: true,
  },
};

export const CAMERA_CONFIG = {
  normalFov: 62,
  maxSpeedFov: 71,
  boostFov: 81,
  boostEnterRate: 1 / 0.12,
  boostExitRate: 1 / 0.28,
  followDistance: 8.6,
  followHeight: 3.65,
  lookAheadDistance: 16,
  impactShakeMaxMs: 180,
} as const;

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  portalMuted: false,
  musicVolume: 0.65,
  sfxVolume: 0.78,
  reducedMotion: false,
  cameraShake: true,
  qualityTier: 'high',
};

export const MUSIC_CONFIG = {
  bpm: 138,
  stepsPerBar: 16,
  barsPerLoop: 32,
  variationBars: 64,
  lookaheadMs: 25,
  scheduleAheadSec: 0.13,
  keyRootMidi: 42, // F#2
} as const;
