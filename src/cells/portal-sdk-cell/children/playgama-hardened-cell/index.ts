import type { SubCell } from '../../../../contracts/kernel';
import type { PortalAdapter, PortalName } from '../../../../contracts/eventsAndPortal';
import manifest from './cell.manifest.json';

export interface PlaygamaBridgeLike {
  initialize?: () => Promise<void>;
  platform?: {
    sendMessage?: (msg: string) => void;
    isAudioEnabled?: boolean;
    isPaused?: boolean;
    on?: (event: string, fn: (val: unknown) => void) => void;
    off?: (event: string, fn: (val: unknown) => void) => void;
  };
  storage?: {
    get?: (keys: string[]) => Promise<Array<string | null>>;
    set?: (keys: string[], values: string[]) => Promise<void>;
  };
  advertisement?: {
    isRewardedSupported?: boolean;
    showInterstitial?: (placement?: string) => Promise<void> | void;
    showRewarded?: (placement?: string) => Promise<void> | void;
    on?: (event: string, fn: (state: string) => void) => void;
    off?: (event: string, fn: (state: string) => void) => void;
  };
}

export class HardenedPlaygamaAdapter implements PortalAdapter {
  readonly name: PortalName = 'playgama';
  readonly supportsCloudSave = true;
  readonly supportsAds = true;
  private rewardSeq = 0;
  private onAudioFn: ((enabled: unknown) => void) | null = null;
  private onPauseFn: ((paused: unknown) => void) | null = null;
  private initialized = false;

  constructor(private readonly bridgeOverride?: PlaygamaBridgeLike) {}

  private get bridge(): PlaygamaBridgeLike | undefined {
    if (this.bridgeOverride) return this.bridgeOverride;
    return typeof window !== 'undefined'
      ? (window as unknown as { bridge?: PlaygamaBridgeLike }).bridge
      : undefined;
  }

  async init(
    onPlatformPause?: (paused: boolean) => void,
    onPlatformMute?: (muted: boolean) => void,
  ): Promise<void> {
    const b = this.bridge;
    if (!b) return;
    try {
      await b.initialize?.();
      this.initialized = true;
    } catch {
      // Keep running even if bridge init throws under local preview
    }

    if (b.platform?.on && onPlatformMute) {
      this.onAudioFn = (enabled: unknown) => onPlatformMute(enabled === false);
      b.platform.on('audio_state_changed', this.onAudioFn);
      if (typeof b.platform.isAudioEnabled === 'boolean') {
        onPlatformMute(!b.platform.isAudioEnabled);
      }
    }

    if (b.platform?.on && onPlatformPause) {
      this.onPauseFn = (paused: unknown) => onPlatformPause(Boolean(paused));
      b.platform.on('pause_state_changed', this.onPauseFn);
      if (b.platform.isPaused) {
        onPlatformPause(true);
      }
    }
  }

  gameplayStart(): void {
    this.bridge?.platform?.sendMessage?.('gameplay_started');
  }

  gameplayStop(): void {
    this.bridge?.platform?.sendMessage?.('gameplay_stopped');
  }

  loadingReady(): void {
    this.bridge?.platform?.sendMessage?.('game_ready');
  }

  async loadSave(key: string): Promise<string | null> {
    try {
      const res = await this.bridge?.storage?.get?.([key]);
      if (Array.isArray(res) && typeof res[0] === 'string') return res[0];
      return null;
    } catch {
      return null;
    }
  }

  async saveData(key: string, payload: string): Promise<boolean> {
    try {
      await this.bridge?.storage?.set?.([key], [payload]);
      return true;
    } catch {
      return false;
    }
  }

  async showInterstitial(placement: string): Promise<boolean> {
    try {
      if (!this.bridge?.advertisement?.showInterstitial) return false;
      await this.bridge.advertisement.showInterstitial(placement);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Playgama-hardened rewarded flow:
   * Only grants reward if `rewarded_state_changed` explicitly emits `'rewarded'` before `'closed'`/`'failed'`.
   * If bridge lacks event listener support (minimal mocks), falls back cleanly to awaiting showRewarded().
   */
  async showRewarded(placement: string): Promise<{ completed: boolean; rewardToken: string }> {
    const adv = this.bridge?.advertisement;
    if (!adv?.showRewarded) {
      return { completed: false, rewardToken: '' };
    }
    if (adv.isRewardedSupported === false) {
      return { completed: false, rewardToken: '' };
    }

    if (adv.on && adv.off) {
      return new Promise((resolve) => {
        let sawRewarded = false;
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          adv.off?.('rewarded_state_changed', handler);
          resolve(
            ok
              ? { completed: true, rewardToken: `pg_${placement}_${Date.now()}_${++this.rewardSeq}` }
              : { completed: false, rewardToken: '' },
          );
        };
        const timer = setTimeout(() => finish(false), 120_000);
        const handler = (state: string) => {
          if (state === 'rewarded') {
            sawRewarded = true;
          } else if (state === 'closed') {
            finish(sawRewarded);
          } else if (state === 'failed') {
            finish(false);
          }
        };
        adv.on?.('rewarded_state_changed', handler);
        try {
          const maybePromise = adv.showRewarded?.(placement);
          if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
            (maybePromise as Promise<void>).catch(() => finish(false));
          }
        } catch {
          finish(false);
        }
      });
    }

    try {
      await adv.showRewarded(placement);
      return { completed: true, rewardToken: `pg_${placement}_${Date.now()}_${++this.rewardSeq}` };
    } catch {
      return { completed: false, rewardToken: '' };
    }
  }

  isMuted(): boolean {
    return this.bridge?.platform?.isAudioEnabled === false;
  }

  dispose(): void {
    const p = this.bridge?.platform;
    if (this.initialized && p?.off) {
      if (this.onAudioFn) p.off('audio_state_changed', this.onAudioFn);
      if (this.onPauseFn) p.off('pause_state_changed', this.onPauseFn);
    }
    this.onAudioFn = null;
    this.onPauseFn = null;
  }
}

export class PlaygamaHardenedChildCell implements SubCell {
  readonly manifest = manifest;

  createPlaygamaAdapter(bridgeOverride?: PlaygamaBridgeLike): PortalAdapter {
    return new HardenedPlaygamaAdapter(bridgeOverride);
  }
}
