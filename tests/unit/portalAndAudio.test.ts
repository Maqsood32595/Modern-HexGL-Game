import { describe, expect, it } from 'vitest';
import { MasterMixer } from '../../src/cells/audio-synth-cell/engine/AudioEngineCore';
import { SynthwaveSequencer } from '../../src/cells/audio-synth-cell/music/SynthwaveSequencer';
import { HardenedPlaygamaAdapter } from '../../src/cells/portal-sdk-cell/children/playgama-hardened-cell';
import { AdCoordinator, LocalPortalAdapter, SaveRepository } from '../../src/cells/portal-sdk-cell/index';
import type { PortalAdapter } from '../../src/contracts/eventsAndPortal';

describe('Portal storage, Playgama hardened rewarded gate & audio DSP structure', () => {
  it('prevents duplicate reward grants for identical callback tokens', async () => {
    const ads = new AdCoordinator(90_000);
    const mockAdapter: PortalAdapter = {
      name: 'playgama',
      supportsAds: true,
      supportsCloudSave: true,
      async init() {},
      gameplayStart() {},
      gameplayStop() {},
      loadingReady() {},
      async loadSave() {
        return null;
      },
      async saveData() {
        return true;
      },
      async showInterstitial() {
        return true;
      },
      async showRewarded() {
        return { completed: true, rewardToken: 'fixed_token_1' };
      },
      isMuted() {
        return false;
      },
      dispose() {},
    };

    let grants = 0;
    const ok1 = await ads.runRewarded(mockAdapter, 'repair', () => {}, () => grants++, () => {});
    const ok2 = await ads.runRewarded(mockAdapter, 'repair', () => {}, () => grants++, () => {});
    expect(ok1).toBe(true);
    expect(ok2).toBe(false);
    expect(grants).toBe(1);
  });

  it('releases both ad pause gates after SDK errors and tolerates offline saves', async () => {
    const ads = new AdCoordinator();
    const fail = async (): Promise<never> => { throw new Error('offline'); };
    const adapter: PortalAdapter = Object.assign(new LocalPortalAdapter(), {
      supportsAds: true, showInterstitial: fail, showRewarded: fail, loadSave: fail,
    });
    let paused = false;
    const begin = () => { paused = true; };
    const end = () => { paused = false; };
    expect(await ads.runInterstitial(adapter, 'finish', begin, end)).toBe(false);
    expect(paused).toBe(false);
    expect(await ads.runRewarded(adapter, 'repair', begin, () => { throw Error('unexpected grant'); }, end)).toBe(false);
    expect(paused).toBe(false);
    expect(ads.canShowInterstitial()).toBe(true);
    expect((await new SaveRepository(adapter).load()).credits).toBe(0);
  });

  it('denies Playgama reward when rewarded ad closes before rewarded state fires', async () => {
    const listeners = new Map<string, ((state: string) => void)[]>();
    const fakeBridge = {
      advertisement: {
        isRewardedSupported: true,
        on: (ev: string, fn: (s: string) => void) => {
          listeners.set(ev, [...(listeners.get(ev) ?? []), fn]);
        },
        off: (ev: string, fn: (s: string) => void) => {
          listeners.set(ev, (listeners.get(ev) ?? []).filter((f) => f !== fn));
        },
        showRewarded: async () => {
          // User aborts ad early without `'rewarded'` firing
          for (const fn of listeners.get('rewarded_state_changed') ?? []) fn('opened');
          for (const fn of listeners.get('rewarded_state_changed') ?? []) fn('closed');
        },
      },
    };
    const adapter = new HardenedPlaygamaAdapter(fakeBridge);
    const aborted = await adapter.showRewarded('repair');
    expect(aborted.completed).toBe(false);

    // Now simulate full ad watch ('opened' -> 'rewarded' -> 'closed')
    fakeBridge.advertisement.showRewarded = async () => {
      for (const fn of listeners.get('rewarded_state_changed') ?? []) fn('opened');
      for (const fn of listeners.get('rewarded_state_changed') ?? []) fn('rewarded');
      for (const fn of listeners.get('rewarded_state_changed') ?? []) fn('closed');
    };
    const completed = await adapter.showRewarded('repair');
    expect(completed.completed).toBe(true);
    expect(completed.rewardToken.startsWith('pg_repair_')).toBe(true);
  });

  it('keeps a legacy Spectre purchase and maps old records to Feisar', async () => {
    const adapter = new LocalPortalAdapter();
    adapter.loadSave = async () => JSON.stringify({
      credits: 172, selectedCraftId: 'spectre-r3', unlockedCrafts: ['spectre-r3', 'feisar'],
      leaderboard: [{ callsign: 'A', timeSec: 42, craftId: 'spectre-r3', trackId: 'orbital-ring', difficulty: 'hard' }],
    });
    const save = await new SaveRepository(adapter).load();
    expect(save.credits).toBe(172);
    expect(save.unlockedCrafts).toEqual(['hex-mk1f', 'feisar']);
    expect(save.selectedCraftId).toBe('feisar');
    expect(save.leaderboard?.[0]?.craftId).toBe('feisar');
  });

  it('recovers cleanly from corrupted saved JSON and persists extended SaveData fields', async () => {
    const brokenAdapter = new LocalPortalAdapter();
    brokenAdapter.loadSave = async () => '{corrupt json';
    const repo = new SaveRepository(brokenAdapter);
    const loaded = await repo.load();
    expect(loaded.schemaVersion).toBeGreaterThanOrEqual(2);
    expect(loaded.bestLapSec).toBeNull();
    expect(loaded.settings.cameraShake).toBe(true);

    let persisted = '';
    const memAdapter = new LocalPortalAdapter();
    memAdapter.saveData = async (_k, v) => {
      persisted = v;
      return true;
    };
    memAdapter.loadSave = async () => persisted;
    const repo2 = new SaveRepository(memAdapter);
    await repo2.save({
      ...loaded,
      selectedTrackId: 'edge-overdrive',
      selectedCraftId: 'feisar',
      selectedDifficulty: 'hard',
      unlockedCrafts: ['hex-mk1f', 'feisar'],
      callsign: 'VIPER',
    });
    const rt = await repo2.load();
    expect(rt.selectedTrackId).toBe('edge-overdrive');
    expect(rt.selectedCraftId).toBe('feisar');
    expect(rt.selectedDifficulty).toBe('hard');
    expect(rt.callsign).toBe('VIPER');
  });

  it('schedules musical notes cleanly without exceeding polyphony bounds', () => {
    const fakeParam = () => ({
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
    });
    const fakeNode = () => ({
      connect() {},
      disconnect() {},
      start() {},
      stop() {},
      gain: fakeParam(),
      frequency: fakeParam(),
      Q: fakeParam(),
      delayTime: fakeParam(),
      threshold: fakeParam(),
      knee: fakeParam(),
      ratio: fakeParam(),
      attack: fakeParam(),
      release: fakeParam(),
      detune: fakeParam(),
      type: 'sine',
      buffer: null,
      onended: null,
    });
    const fakeCtx = {
      sampleRate: 44100,
      currentTime: 0,
      destination: {},
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createGain: fakeNode,
      createDynamicsCompressor: fakeNode,
      createDelay: fakeNode,
      createBiquadFilter: fakeNode,
      createConvolver: fakeNode,
      createOscillator: fakeNode,
      createBufferSource: fakeNode,
    } as unknown as BaseAudioContext;

    const mixer = new MasterMixer(fakeCtx);
    const seq = new SynthwaveSequencer(mixer);
    seq.updateDynamics({ phase: 'RACING', speedRatio: 1.0, boosting: true, shieldRatio: 1 });
    seq.renderOfflineWindow(4.0);
    expect(seq.stats.activeVoices).toBeLessThanOrEqual(24);
    expect(seq.stats.activeVoices).toBeGreaterThan(0);
  });
});
