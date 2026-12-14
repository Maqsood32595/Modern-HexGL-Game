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

export const CRAFT_CATALOG: readonly CraftSpec[] = [
  {
    id: 'hex-mk1f',
    name: 'HEX MKI-F',
    className: 'BALANCED CLASS',
    glbUrl: './assets/ships/hexmk1f.glb',
    primaryHex: 0x2674c4,
    accentHex: 0xff8a00,
    unlockCost: 0,
    statBars: { speed: 86, handling: 86, shield: 88 },
    speedMult: 1.0,
    accelMult: 1.0,
    steerMult: 1.0,
    shieldCapacity: 100,
    description: 'Twin-turbine vanguard built for every anti-gravity circuit.',
  },
  {
    id: 'phantom-x1',
    name: 'PHANTOM X1',
    className: 'AGILITY CLASS',
    glbUrl: './assets/ships/phantom_x1.glb',
    primaryHex: 0xf1f5f9,
    accentHex: 0xff4c29,
    unlockCost: 250,
    statBars: { speed: 84, handling: 98, shield: 76 },
    speedMult: 0.98,
    accelMult: 1.06,
    steerMult: 1.18,
    shieldCapacity: 88,
    description: 'Needle-wing interceptor tuned for razor-sharp canyon Apexes.',
  },
  {
    id: 'vortex-s2',
    name: 'VORTEX S2',
    className: 'VELOCITY CLASS',
    glbUrl: './assets/ships/vortex_s2.glb',
    primaryHex: 0xdbeafe,
    accentHex: 0x00e5ff,
    unlockCost: 500,
    statBars: { speed: 98, handling: 79, shield: 74 },
    speedMult: 1.08,
    accelMult: 1.1,
    steerMult: 0.94,
    shieldCapacity: 85,
    description: 'Twin-hull catamaran built for top-end orbital overdrive.',
  },
  {
    id: 'spectre-r3',
    name: 'SPECTRE R3',
    className: 'DEFENSE CLASS',
    glbUrl: './assets/ships/spectre_r3.glb',
    primaryHex: 0x334155,
    accentHex: 0xa855f7,
    unlockCost: 850,
    statBars: { speed: 82, handling: 84, shield: 100 },
    speedMult: 0.97,
    accelMult: 0.96,
    steerMult: 1.02,
    shieldCapacity: 125,
    description: 'Heavy stealth hull engineered to shrug off barrier impacts.',
  },
] as const;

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
  normal: { id: 'normal', label: 'NORMAL', playerSpeedMult: 1.0, rivalSpeedMult: 1.0, creditMult: 1.0 },
  hard: { id: 'hard', label: 'HARD', playerSpeedMult: 1.08, rivalSpeedMult: 1.12, creditMult: 1.25 },
  expert: { id: 'expert', label: 'EXPERT', playerSpeedMult: 1.16, rivalSpeedMult: 1.22, creditMult: 1.6 },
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
