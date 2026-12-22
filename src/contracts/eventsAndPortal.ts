import type { SliceId, Setup, SlicePreferences } from '../kernel/SliceSwitches';
import type {
  AudioSettings,
  CraftId,
  DifficultyTier,
  GamePhase,
  PauseReason,
  QualityTier,
  SaveData,
  TrackId,
} from './simulation';

export type PortalName = 'local' | 'playgama' | 'crazygames' | 'itch';

export type RewardType = 'repair' | 'fullBoost';

export interface GameEvents {
  'setup.changed': { setup: Setup };
  'slice.changed': { id: SliceId; enabled: boolean };
  'garage.preview': { craftId: CraftId | null };
  'garage.viewport': { left: number; top: number; width: number; height: number };
  'garage.orbit': { yaw?: number; pitch?: number; zoom?: number; reset?: boolean; lettering?: boolean };
  'garage.fitting': { part:number; preview:boolean; installed:boolean } | null;
  'garage.model': { craftId: CraftId; ready: boolean };
  'progress.saved': Record<string,never>;
  'application.ready': { timestamp: number };
  'ship.contact': { offset: number; distance: number; side: -1 | 1; impulse: number };
  'traffic.hit': { damage: number; lostPoints: number };
  'traffic.dodged': { count: number };
  'endless.advanced': { trackId: TrackId; completed: number };
  'pickup.paid': { amount: number; source: string };
  'pickups.changed': { kind: 'speed' | 'health'; padId: string };
  'course.changed': Record<string, never>;
  'track.ready': { trackId: TrackId; length: number; checkpoints: number; boostPads: number; repairPads: number };
  'track.selected': { trackId: TrackId };
  'craft.selected': { craftId: CraftId; unlocked: boolean };
  'craft.unlocked': { craftId: CraftId; remainingCredits: number };
  'difficulty.selected': { difficulty: DifficultyTier };
  'leaderboard.updated': { count: number };
  'track.checkpoint': { index: number; total: number; lap: number };
  'track.boostPad': { padId: string; speedBoost: number; reserveGain: number; chain: number };
  'track.repairPad': { padId: string; shieldGain: number };
  'collision.started': { side: -1 | 1; impulse: number };
  'collision.ended': Record<string, never>;
  'shield.changed': { shield: number; delta: number };
  'lap.completed': { lap: number; totalLaps: number; lapTimeSec: number; cleanLap: boolean };
  'race.reset': { reason: 'menu' | 'restart' };
  'race.started': { fullBoostGranted: boolean };
  'race.finished': { elapsedTimeSec: number; bestLapSec: number | null; creditsEarned: number };
  'race.crashed': { reason: string; elapsedTimeSec: number };
  'boost.started': { boost: number };
  'boost.ended': Record<string, never>;
  'boost.changed': { boost: number };
  'ship.nearMiss': { combo: number; points: number; wallDistance: number };
  'combo.changed': { combo: number };
  'pause.changed': { paused: boolean; reasons: readonly PauseReason[] };
  'phase.changed': { from: GamePhase; to: GamePhase };
  'countdown.tick': { remaining: number; label: string };
  'renderer.ready': { webgl: boolean };
  'renderer.qualityChanged': { tier: QualityTier; dpr: number };
  'renderer.bloomAutoDisabled': { avgFrameMs: number };
  'renderer.contextLost': Record<string, never>;
  'renderer.contextRestored': Record<string, never>;
  'audio.unlocked': Record<string, never>;
  'audio.stateChanged': { active: boolean };
  'audio.unavailable': { reason: string };
  'audio.settingsChanged': AudioSettings;
  'portal.ready': { portal: PortalName; supportsAds: boolean; supportsCloudSave: boolean };
  'storage.loaded': SaveData;
  'storage.saved': { ok: boolean };
  'ad.started': { kind: 'interstitial' | 'rewarded'; placement: string };
  'ad.completed': { kind: 'interstitial' | 'rewarded'; placement: string; rewarded: boolean };
  'ad.failed': { kind: 'interstitial' | 'rewarded'; placement: string; reason: string };
  'reward.requested': { type: RewardType };
  'reward.repairGranted': { amount: number; rewardId: string };
  'reward.fullBoostGranted': { rewardId: string };
}

export interface GameCommands {
  'app.useSetup': { setup: Setup; replace?: SlicePreferences };
  'app.setSlice': { id: SliceId; enabled: boolean };
  'app.selectTrack': { trackId: TrackId };
  'app.selectCraft': { craftId: CraftId };
  'app.unlockCraft': { craftId: CraftId };
  'app.selectDifficulty': { difficulty: DifficultyTier };
  'app.setCallsign': { callsign: string };
  'app.startRace': { endless?: boolean; dodge?: boolean; career?:number; solo?:boolean };
  'app.nextRace': Record<string, never>;
  'app.restartRace': Record<string, never>;
  'app.returnToMenu': Record<string, never>;
  'app.togglePause': { reason?: PauseReason };
  'app.setPauseReason': { reason: PauseReason; active: boolean };
  'app.updateSettings': Partial<AudioSettings>;
  'app.requestReward': { type: RewardType };
  'app.setQualityTier': { tier: QualityTier };
  'app.touchInput': { left: boolean; right: boolean; boost: boolean; brake: boolean };
  'app.forcePhaseForTest': { phase: GamePhase; shield?: number; elapsedTimeSec?: number; lap?: number };
}

export interface PortalAdapter {
  readonly name: PortalName;
  readonly supportsCloudSave: boolean;
  readonly supportsAds: boolean;
  init(onPlatformPause?: (paused: boolean) => void, onPlatformMute?: (muted: boolean) => void): Promise<void>;
  gameplayStart(): void;
  gameplayStop(): void;
  loadingReady(): void;
  loadSave(key: string): Promise<string | null>;
  saveData(key: string, payload: string): Promise<boolean>;
  showInterstitial(placement: string): Promise<boolean>;
  showRewarded(placement: string): Promise<{ completed: boolean; rewardToken: string }>;
  isMuted(): boolean;
  dispose(): void;
}
