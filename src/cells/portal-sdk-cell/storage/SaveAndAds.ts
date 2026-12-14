import { DEFAULT_AUDIO_SETTINGS } from '../../../config/gameConfig';
import type { PortalAdapter, RewardType } from '../../../contracts/eventsAndPortal';
import type { CraftId, DifficultyTier, LeaderboardEntry, SaveData, TrackId } from '../../../contracts/simulation';
import { createDefaultSaveData } from '../../../kernel/SessionStore';

const SAVE_KEY = 'hexgl_fractal_save_v1';

const VALID_TRACKS = new Set<TrackId>(['cityscape-reborn', 'fractal-warp-canyon', 'orbital-ring', 'edge-overdrive']);
const VALID_CRAFTS = new Set<CraftId>(['hex-mk1f', 'phantom-x1', 'vortex-s2', 'spectre-r3']);
const VALID_DIFFS = new Set<DifficultyTier>(['normal', 'hard', 'expert']);

export class SaveRepository {
  constructor(private readonly adapter: PortalAdapter) {}

  async load(): Promise<SaveData> {
    const raw = await this.adapter.loadSave(SAVE_KEY);
    if (!raw) return createDefaultSaveData();
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const unlocked = Array.isArray(parsed.unlockedCrafts)
        ? Array.from(new Set(['hex-mk1f' as CraftId, ...parsed.unlockedCrafts.filter((c): c is CraftId => VALID_CRAFTS.has(c))]))
        : (['hex-mk1f'] as CraftId[]);
      const leaderboard: LeaderboardEntry[] = Array.isArray(parsed.leaderboard)
        ? parsed.leaderboard
            .filter((e) => e && typeof e.timeSec === 'number' && Number.isFinite(e.timeSec))
            .slice(0, 24)
        : [];
      return {
        schemaVersion: 2,
        selectedTrackId: parsed.selectedTrackId && VALID_TRACKS.has(parsed.selectedTrackId) ? parsed.selectedTrackId : 'cityscape-reborn',
        selectedCraftId: parsed.selectedCraftId && VALID_CRAFTS.has(parsed.selectedCraftId) ? parsed.selectedCraftId : 'hex-mk1f',
        selectedDifficulty: parsed.selectedDifficulty && VALID_DIFFS.has(parsed.selectedDifficulty) ? parsed.selectedDifficulty : 'normal',
        unlockedCrafts: unlocked,
        callsign:
          typeof parsed.callsign === 'string' && parsed.callsign.trim().length > 0
            ? parsed.callsign.trim().slice(0, 10).toUpperCase()
            : 'ACE-01',
        leaderboard,
        bestLapSec: typeof parsed.bestLapSec === 'number' && Number.isFinite(parsed.bestLapSec) ? parsed.bestLapSec : null,
        bestRaceSec: typeof parsed.bestRaceSec === 'number' && Number.isFinite(parsed.bestRaceSec) ? parsed.bestRaceSec : null,
        credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, Math.floor(parsed.credits)) : 0,
        pendingFullBoost: Boolean(parsed.pendingFullBoost),
        settings: {
          ...DEFAULT_AUDIO_SETTINGS,
          ...(parsed.settings || {}),
        },
      };
    } catch {
      return createDefaultSaveData();
    }
  }

  async save(data: SaveData): Promise<boolean> {
    try {
      return await this.adapter.saveData(SAVE_KEY, JSON.stringify(data));
    } catch {
      return false;
    }
  }
}

export class AdCoordinator {
  private readonly grantedTokens = new Set<string>();
  private lastInterstitialAt = -Infinity;
  private adActive = false;

  constructor(private readonly minInterstitialSpacingMs = 90_000) {}

  canShowInterstitial(nowMs = Date.now()): boolean {
    return !this.adActive && nowMs - this.lastInterstitialAt >= this.minInterstitialSpacingMs;
  }

  async runInterstitial(
    adapter: PortalAdapter,
    placement: string,
    onStart: () => void,
    onDone: (shown: boolean) => void,
  ): Promise<boolean> {
    if (!adapter.supportsAds || !this.canShowInterstitial()) return false;
    this.adActive = true;
    onStart();
    try {
      const shown = await adapter.showInterstitial(placement);
      if (shown) this.lastInterstitialAt = Date.now();
      onDone(shown);
      return shown;
    } finally {
      this.adActive = false;
    }
  }

  async runRewarded(
    adapter: PortalAdapter,
    type: RewardType,
    onStart: () => void,
    onGranted: (token: string) => void,
    onFailed: (reason: string) => void,
  ): Promise<boolean> {
    if (!adapter.supportsAds || this.adActive) {
      onFailed('Rewarded ads unavailable');
      return false;
    }
    this.adActive = true;
    onStart();
    try {
      const res = await adapter.showRewarded(type);
      if (!res.completed || !res.rewardToken) {
        onFailed('Reward not completed');
        return false;
      }
      if (this.grantedTokens.has(res.rewardToken)) {
        onFailed('Duplicate reward token blocked');
        return false;
      }
      this.grantedTokens.add(res.rewardToken);
      onGranted(res.rewardToken);
      return true;
    } finally {
      this.adActive = false;
    }
  }
}
