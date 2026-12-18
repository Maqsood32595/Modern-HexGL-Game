export type TrackId =
  | 'cityscape-reborn'
  | 'fractal-warp-canyon'
  | 'orbital-ring'
  | 'edge-overdrive'
  | 'tideway' | 'ion-glacier' | 'solar-forge' | 'zenith-spire';

export type TrackTheme = 'dawn' | 'warp' | 'orbital' | 'edge';

export type CraftId = 'hex-mk1f' | 'phantom-x1' | 'vortex-s2' | 'feisar' | 'halo-gt' | 'talon' | 'dart' | 'ray';

export type DifficultyTier = 'normal' | 'hard' | 'expert';

export interface CraftSpec {
  readonly id: CraftId;
  readonly name: string;
  readonly className: string;
  readonly glbUrl: string;
  readonly primaryHex: number;
  readonly accentHex: number;
  readonly unlockCost: number;
  readonly speedMult: number;
  readonly accelMult: number;
  readonly steerMult: number;
  readonly shieldCapacity: number;
  readonly description: string;
}

export interface LeaderboardEntry {
  readonly callsign: string;
  readonly trackId: TrackId;
  readonly craftId: CraftId;
  readonly difficulty: DifficultyTier;
  readonly timeSec: number;
  readonly bestLapSec: number | null;
  readonly score: number;
  readonly dateMs: number;
}

export interface RivalSnapshot {
  previous?: {distance:number; offset:number; bank:number};
  plan?: { targetSpeed: number; acceleration: number; lane: number; boosting: boolean };
  id: number;
  craftId: CraftId;
  distance: number;
  lateralOffset: number;
  speed: number;
  bank: number;
  colorHex: number;
}

export type GamePhase =
  | 'BOOT'
  | 'LOADING'
  | 'MENU'
  | 'COUNTDOWN'
  | 'RACING'
  | 'PAUSED'
  | 'CRASHED'
  | 'FINISHED'
  | 'RESULTS'
  | 'RESTART';

export type PauseReason =
  | 'USER'
  | 'DOCUMENT_HIDDEN'
  | 'WINDOW_BLUR'
  | 'PORTAL'
  | 'ADVERTISEMENT'
  | 'WEBGL_CONTEXT_LOST';

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  readonly tier: QualityTier;
  readonly maxDesktopPixelRatio: number;
  readonly maxMobilePixelRatio: number;
  readonly visibleParticles: number;
  readonly bloomEnabled: boolean;
  readonly buildingInstances: number;
  readonly thrusterRibbons: number;
  readonly dynamicShadows: boolean;
  readonly speedLines: boolean;
}

export interface InputFrame {
  steer: number;
  throttle: number;
  brake: number;
  boost: boolean;
}

export interface ShipState {
  distance: number;
  lateralOffset: number;
  speed: number;
  lateralVelocity: number;
  bank: number;
  boost: number;
  boosting: boolean;
  drifting: boolean;
  drafting: boolean;
  hoverOffset: number;
  shield: number;
  nearMissActive: boolean;
  combo: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface TrackSample {
  distance: number;
  position: Vec3Like;
  tangent: Vec3Like;
  normal: Vec3Like;
  binormal: Vec3Like;
  curvature: number;
  halfWidth: number;
  bankAngle: number;
}

export interface MotionProposal {
  previousDistance: number;
  nextDistance: number;
  previousOffset: number;
  nextOffset: number;
  speed: number;
  lateralVelocity: number;
  dt: number;
}

export interface CollisionResult {
  resolvedOffset: number;
  resolvedSpeed: number;
  resolvedLateralVelocity: number;
  impulse: number;
  side: -1 | 0 | 1;
  contact: boolean;
  wallDistance: number;
}

export interface AudioSettings {
  muted: boolean;
  portalMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
  reducedMotion: boolean;
  cameraShake: boolean;
  qualityTier: QualityTier;
}

export interface EndlessEntry {
  readonly callsign: string;
  readonly craftId: CraftId;
  readonly speed: number;
  readonly health: number;
  readonly circuits: number;
}

export interface DodgeEntry {
  readonly callsign: string;
  readonly craftId: CraftId;
  readonly dodges: number;
  readonly circuits: number;
}

export interface SaveData {
  ghosts?:Record<string,number[]>;
  parts?:Partial<Record<CraftId,number[]>>;
  stars?: number[];
  dodgeRanks?: DodgeEntry[];
  setup?: import('../kernel/SliceSwitches').Setup;
  otherSlices?: import('../kernel/SliceSwitches').SlicePreferences;
  endlessRanks?: EndlessEntry[];
  slices?: import('../kernel/SliceSwitches').SlicePreferences;
  schemaVersion: number;
  selectedTrackId?: TrackId;
  selectedCraftId?: CraftId;
  selectedDifficulty?: DifficultyTier;
  unlockedCrafts?: CraftId[];
  callsign?: string;
  pilotNamed?:boolean;
  leaderboard?: LeaderboardEntry[];
  bestLapSec: number | null;
  bestRaceSec: number | null;
  credits: number;
  pendingFullBoost: boolean;
  settings: AudioSettings;
}

export interface PickupCounts {
  speedPads: number;
  healthPads: number;
  speed: number;
  health: number;
  totalSpeed: number;
  totalHealth: number;
  missedSpeed: number;
  missedHealth: number;
  readonly completedLaps: {speed:number; health:number}[];
}

export interface RaceSnapshot {
  readonly pickups: PickupCounts;
  rules: import('./feature').RaceRules;
  pickupCoins: number;
  /** Clean passes in the current run, independent of collision penalties. */
  dodges: number;
  dodgeScore: number;
  solo?:boolean;
  career?:number;
  endless: boolean;
  tierBonuses: boolean;
  phase: GamePhase;
  trackId: TrackId;
  craftId: CraftId;
  difficulty: DifficultyTier;
  position: number;
  previousShip: ShipState;
  ship: ShipState;
  rivals: RivalSnapshot[];
  track: TrackSample;
  trackLength: number;
  lap: number;
  totalLaps: number;
  currentLapTimeSec: number;
  elapsedTimeSec: number;
  countdownValue: number;
  lastLapTimeSec: number | null;
  bestLapSec: number | null;
  bestRaceSec: number | null;
  creditsEarned: number;
  score: number;
  nearMissCount: number;
  boostChain: number;
  repairUsedThisRace: boolean;
  collisionImpulse: number;
  wallContact: boolean;
  crashReason: string | null;
  pausedReasons: readonly PauseReason[];
}
