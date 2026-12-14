import type { PortalAdapter, PortalName } from '../../../contracts/eventsAndPortal';
import { HardenedPlaygamaAdapter } from '../children/playgama-hardened-cell';

export { HardenedPlaygamaAdapter as PlaygamaPortalAdapter };

interface CrazyGamesSdkLike {
  SDK?: {
    init?: () => Promise<void>;
    game?: {
      gameplayStart?: () => void;
      gameplayStop?: () => void;
      loadingStop?: () => void;
      settings?: { muteAudio?: boolean };
    };
    data?: {
      getItem?: (key: string) => string | null;
      setItem?: (key: string, val: string) => void;
    };
    ad?: {
      requestAd?: (
        kind: 'midgame' | 'rewarded',
        cbs: { adStarted?: () => void; adFinished?: () => void; adError?: (err: unknown) => void },
      ) => void;
    };
  };
}

function safeLocalGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeLocalSet(key: string, val: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
}

export class LocalPortalAdapter implements PortalAdapter {
  readonly name: PortalName = 'local';
  readonly supportsCloudSave = false;
  readonly supportsAds = false;

  async init(): Promise<void> {}
  gameplayStart(): void {}
  gameplayStop(): void {}
  loadingReady(): void {}

  async loadSave(key: string): Promise<string | null> {
    return safeLocalGet(key);
  }

  async saveData(key: string, payload: string): Promise<boolean> {
    return safeLocalSet(key, payload);
  }

  async showInterstitial(_placement: string): Promise<boolean> {
    return false;
  }

  async showRewarded(_placement: string): Promise<{ completed: boolean; rewardToken: string }> {
    return { completed: false, rewardToken: '' };
  }

  isMuted(): boolean {
    return false;
  }

  dispose(): void {}
}

export class ItchPortalAdapter extends LocalPortalAdapter {
  override readonly name: PortalName = 'itch';
}

export class CrazyGamesPortalAdapter implements PortalAdapter {
  readonly name: PortalName = 'crazygames';
  readonly supportsCloudSave = true;
  readonly supportsAds = true;
  private rewardSeq = 0;

  private get sdk(): CrazyGamesSdkLike['SDK'] | undefined {
    return typeof window !== 'undefined'
      ? (window as unknown as { CrazyGames?: CrazyGamesSdkLike }).CrazyGames?.SDK
      : undefined;
  }

  async init(): Promise<void> {
    try {
      await this.sdk?.init?.();
    } catch {
      // Graceful fallback
    }
  }

  gameplayStart(): void {
    this.sdk?.game?.gameplayStart?.();
  }

  gameplayStop(): void {
    this.sdk?.game?.gameplayStop?.();
  }

  loadingReady(): void {
    this.sdk?.game?.loadingStop?.();
  }

  async loadSave(key: string): Promise<string | null> {
    try {
      const val = this.sdk?.data?.getItem?.(key);
      return val ?? safeLocalGet(key);
    } catch {
      return safeLocalGet(key);
    }
  }

  async saveData(key: string, payload: string): Promise<boolean> {
    try {
      this.sdk?.data?.setItem?.(key, payload);
      return true;
    } catch {
      return safeLocalSet(key, payload);
    }
  }

  async showInterstitial(_placement: string): Promise<boolean> {
    return new Promise((resolve) => {
      const req = this.sdk?.ad?.requestAd;
      if (!req) {
        resolve(false);
        return;
      }
      req('midgame', {
        adFinished: () => resolve(true),
        adError: () => resolve(false),
      });
    });
  }

  async showRewarded(placement: string): Promise<{ completed: boolean; rewardToken: string }> {
    return new Promise((resolve) => {
      const req = this.sdk?.ad?.requestAd;
      if (!req) {
        resolve({ completed: false, rewardToken: '' });
        return;
      }
      req('rewarded', {
        adFinished: () => resolve({ completed: true, rewardToken: `cg_${placement}_${Date.now()}_${++this.rewardSeq}` }),
        adError: () => resolve({ completed: false, rewardToken: '' }),
      });
    });
  }

  isMuted(): boolean {
    return Boolean(this.sdk?.game?.settings?.muteAudio);
  }

  dispose(): void {}
}

export function detectPortalAdapter(): PortalAdapter {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { bridge?: unknown; CrazyGames?: unknown };
    const query = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('portal') : null;
    if (w.bridge || query === 'playgama') return new HardenedPlaygamaAdapter();
    if (w.CrazyGames || query === 'crazygames') return new CrazyGamesPortalAdapter();
    if (typeof location !== 'undefined' && /itch\.io|hwcdn\.net/i.test(location.hostname)) {
      return new ItchPortalAdapter();
    }
  }
  return new LocalPortalAdapter();
}
