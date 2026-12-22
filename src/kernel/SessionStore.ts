import { sanitizeSlices } from './SliceSwitches';
import { STARTER_CRAFT, DEFAULT_AUDIO_SETTINGS } from '../config/gameConfig';
import type { SessionService, TypedEventBus } from '../contracts/kernel';
import type { AudioSettings, SaveData } from '../contracts/simulation';

export const SAVE_VERSION = 3;

export function createDefaultSaveData(): SaveData {
  return {
    schemaVersion: SAVE_VERSION,
    slices: {},
    setup: 'A',
    selectedTrackId: 'cityscape-reborn',
    selectedCraftId: STARTER_CRAFT,
    selectedDifficulty: 'normal',
    unlockedCrafts: [STARTER_CRAFT],
    callsign: 'ACE-01',
    leaderboard: [],
    endlessRanks: [],
    dodgeRanks: [],
    bestLapSec: null,
    bestRaceSec: null,
    credits: 0,
    pendingFullBoost: false,
    settings: { ...DEFAULT_AUDIO_SETTINGS },
  };
}

export class SessionStore implements SessionService {
  private state: SaveData = createDefaultSaveData();

  constructor(private readonly events: TypedEventBus) {}

  getSaveData(): Readonly<SaveData> {
    return this.state;
  }

  replaceSaveData(next: SaveData): void {
    const defaults = createDefaultSaveData();
    const unlocked = Array.isArray(next.unlockedCrafts) && next.unlockedCrafts.length > 0
      ? Array.from(new Set([STARTER_CRAFT, ...next.unlockedCrafts]))
      : defaults.unlockedCrafts;
    this.state = {
      ...defaults,
      ...next,
      slices: sanitizeSlices(next.slices),
      setup: next.setup === 'B' ? 'B' : 'A',
      otherSlices: next.otherSlices ? sanitizeSlices(next.otherSlices) : undefined,
      schemaVersion: SAVE_VERSION,
      unlockedCrafts: unlocked,
      dodgeRanks: Array.isArray(next.dodgeRanks) ? next.dodgeRanks.slice(0, 8) : [],
      endlessRanks: Array.isArray(next.endlessRanks) ? next.endlessRanks.slice(0, 8) : [],
      leaderboard: Array.isArray(next.leaderboard) ? next.leaderboard.slice(0, 64) : [],
      settings: {
        ...DEFAULT_AUDIO_SETTINGS,
        ...(next.settings || {}),
      },
    };
  }

  updateSaveData(mutator: (draft: SaveData) => void): SaveData {
    mutator(this.state);
    return this.state;
  }

  updateSettings(patch: Partial<AudioSettings>): AudioSettings {
    this.state.settings = {
      ...this.state.settings,
      ...patch,
    };
    this.events.emit('audio.settingsChanged', { ...this.state.settings });
    return this.state.settings;
  }
}
