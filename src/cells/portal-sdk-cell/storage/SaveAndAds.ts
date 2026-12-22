import { compareEndless } from '../../../shared/utils/endlessRanks';
import { sanitizeSlices } from '../../../kernel/SliceSwitches';
import { STARTER_CRAFT, CRAFT_CATALOG, DEFAULT_AUDIO_SETTINGS } from '../../../config/gameConfig';
import type { PortalAdapter, RewardType } from '../../../contracts/eventsAndPortal';
import type { CraftId, DifficultyTier, LeaderboardEntry, SaveData, TrackId } from '../../../contracts/simulation';
import { createDefaultSaveData, SAVE_VERSION } from '../../../kernel/SessionStore';

const SAVE_KEY = 'hexgl_evolution_save_v1';

import { TRACK_CATALOG } from '../../../config/trackLayoutConfig';
const VALID_TRACKS = new Set<TrackId>(TRACK_CATALOG.map(t=>t.id));
const VALID_CRAFTS = new Set(CRAFT_CATALOG.map(c => c.id));
const VALID_DIFFS = new Set<DifficultyTier>(['normal', 'hard', 'expert']);

export class SaveRepository {
  private pendingSave: Promise<boolean> = Promise.resolve(true);

  constructor(private readonly adapter: PortalAdapter) {}

  async load(): Promise<SaveData> {
    try {
      const raw = await this.adapter.loadSave(SAVE_KEY);
      if (!raw) return createDefaultSaveData();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      // Preserve purchases made before Feisar replaced the old fourth hull.
      const migrate = (id: string): CraftId => id === 'spectre-r3' ? 'feisar' : id as CraftId;
      if (parsed.selectedCraftId) parsed.selectedCraftId = migrate(parsed.selectedCraftId);
      const purchases = Array.isArray(parsed.unlockedCrafts) ? parsed.unlockedCrafts.map(migrate) : [];
      // Before v3 every profile was granted HEX. Keep an upgraded HEX available
      // so a player can still use paid parts, but don't grant a free flagship.
      const legacy = (parsed.schemaVersion ?? 1) < 3;
      const upgrades = parsed.parts?.['hex-mk1f'];
      const invested = Array.isArray(upgrades) && upgrades.slice(0,8).some(n => Number.isInteger(n) && n > 0 && n <= 3);
      const unlocked = Array.from(new Set<CraftId>([STARTER_CRAFT, ...purchases.filter(id =>
        VALID_CRAFTS.has(id) && (id !== 'hex-mk1f' || !legacy || invested)
      )]));
      const leaderboard: LeaderboardEntry[] = Array.isArray(parsed.leaderboard)
        ? parsed.leaderboard
            .map(e => e && ({ ...e, craftId: migrate(e.craftId) }))
            .filter(e => e && typeof e.callsign === 'string' && VALID_TRACKS.has(e.trackId) &&
              VALID_CRAFTS.has(e.craftId) && VALID_DIFFS.has(e.difficulty) && Number.isFinite(e.timeSec) && e.timeSec > 0)
            .slice(0, VALID_TRACKS.size*8)
        : [];
      const settings = { ...DEFAULT_AUDIO_SETTINGS };
      const saved = parsed.settings;
      if (saved) {
        for (const key of ['musicVolume', 'sfxVolume'] as const) {
          if (Number.isFinite(saved[key])) settings[key] = Math.min(1, Math.max(0, saved[key]));
        }
        for (const key of ['muted', 'cameraShake', 'reducedMotion'] as const) {
          if (typeof saved[key] === 'boolean') settings[key] = saved[key];
        }
        if (['low', 'medium', 'high'].includes(saved.qualityTier)) settings.qualityTier = saved.qualityTier;
      }
      return {
        schemaVersion: SAVE_VERSION,
        slices: sanitizeSlices(parsed.slices),
        setup: parsed.setup === 'B' ? 'B' : 'A',
        otherSlices: parsed.otherSlices ? sanitizeSlices(parsed.otherSlices) : undefined,
        selectedTrackId: parsed.selectedTrackId && VALID_TRACKS.has(parsed.selectedTrackId) ? parsed.selectedTrackId : 'cityscape-reborn',
        selectedCraftId: parsed.selectedCraftId && unlocked.includes(parsed.selectedCraftId) ? parsed.selectedCraftId : STARTER_CRAFT,
        selectedDifficulty: parsed.selectedDifficulty && VALID_DIFFS.has(parsed.selectedDifficulty) ? parsed.selectedDifficulty : 'normal',
        unlockedCrafts: unlocked,
        pilotNamed:typeof parsed.callsign==='string' && !!parsed.callsign.trim() &&
          (parsed.pilotNamed??parsed.callsign.trim().toUpperCase()!=='ACE-01')===true,
        callsign:
          typeof parsed.callsign === 'string' && parsed.callsign.trim().length > 0
            ? parsed.callsign.trim().slice(0, 10).toUpperCase()
            : 'ACE-01',
        ghosts:Object.fromEntries(Object.entries(parsed.ghosts??{}).filter(([k,v])=>{
          const [track,diff]=k.split('/');
          return VALID_TRACKS.has(track as TrackId)&&VALID_DIFFS.has(diff as DifficultyTier)&&k===track+'/'+diff&&
            Array.isArray(v)&&v.length===130&&v.every((x,i)=>Number.isSafeInteger(x)&&
              (i%2?Math.abs(x)<=2000:x>=0&&x<=3600000&&(i===0||x>v[i-2]!)));
        })),
        parts:Object.fromEntries([...VALID_CRAFTS].flatMap(id=>{
          const parts=parsed.parts?.[id];
          return Array.isArray(parts)?[[id,parts.slice(0,8).map(n=>Number.isInteger(n)&&n>=0&&n<=3?n:0)]]:[];
        })),
        stars:Array.isArray(parsed.stars)?parsed.stars.slice(0,40).map(n=>Number.isInteger(n)&&n>=0&&n<=3?n:0):[],
        leaderboard,
        dodgeRanks: Array.isArray(parsed.dodgeRanks) ? parsed.dodgeRanks
          .filter(row => row && typeof row.callsign === 'string' && VALID_CRAFTS.has(row.craftId) &&
            Number.isSafeInteger(row.dodges) && row.dodges > 0 && Number.isSafeInteger(row.circuits) && row.circuits >= 0)
          .map(row => ({ ...row, callsign: row.callsign.slice(0, 10) }))
          .sort((a,b) => b.dodges - a.dodges)
          .slice(0, 8) : [],
        endlessRanks: Array.isArray(parsed.endlessRanks) ? parsed.endlessRanks
          .filter(row => row && typeof row.callsign === 'string' && VALID_CRAFTS.has(row.craftId) &&
            [row.speed, row.health, row.circuits].every(n => Number.isSafeInteger(n) && n >= 0))
          .map(row => ({ ...row, callsign: row.callsign.slice(0, 10) }))
          .sort(compareEndless)
          .slice(0, 8) : [],
        bestLapSec: typeof parsed.bestLapSec === 'number' && Number.isFinite(parsed.bestLapSec) ? parsed.bestLapSec : null,
        bestRaceSec: typeof parsed.bestRaceSec === 'number' && Number.isFinite(parsed.bestRaceSec) ? parsed.bestRaceSec : null,
        credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, Math.floor(parsed.credits)) : 0,
        pendingFullBoost: Boolean(parsed.pendingFullBoost),
        settings,
      };
    } catch {
      return createDefaultSaveData();
    }
  }

  save(data: SaveData): Promise<boolean> {
    // Snapshot synchronously, then serialize portal writes so a slow purchase
    // save cannot overwrite the following equip or finish.
    const payload = JSON.stringify(data);
    this.pendingSave = this.pendingSave.then(() => this.adapter.saveData(SAVE_KEY, payload)).catch(() => false);
    return this.pendingSave;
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
      let shown = false;
      try {
        shown = await adapter.showInterstitial(placement);
      } catch {
        // Always release the advertisement pause on an SDK rejection.
      }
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
      let res;
      try {
        res = await adapter.showRewarded(type);
      } catch {
        onFailed('Reward unavailable');
        return false;
      }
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
