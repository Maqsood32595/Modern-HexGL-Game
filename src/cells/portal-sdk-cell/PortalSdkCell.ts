import { GAMEPLAY_CONFIG } from '../../config/gameConfig';
import type { PortalAdapter } from '../../contracts/eventsAndPortal';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import { ChildKernel } from '../../kernel/ChildKernel';
import manifest from './cell.manifest.json';
import { detectPortalAdapter } from './adapters/PortalAdapters';
import { PlaygamaHardenedChildCell } from './children/playgama-hardened-cell';
import { AdCoordinator, SaveRepository } from './storage/SaveAndAds';

export class PortalSdkCell implements Cell {
  readonly manifest = manifest;
  private adapter: PortalAdapter;
  private storage!: SaveRepository;
  private ads!: AdCoordinator;
  private unsubs: (() => void)[] = [];
  private domCleanup: (() => void)[] = [];

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly playgamaChild = new PlaygamaHardenedChildCell();

  constructor(customAdapter?: PortalAdapter) {
    this.adapter = customAdapter ?? detectPortalAdapter();
  }

  create(): void {
    this.childKernel.register(this.playgamaChild);
    this.childKernel.createAll();
    this.storage = new SaveRepository(this.adapter);
    this.ads = new AdCoordinator(90_000);
  }

  async init(context: CellContext): Promise<void> {
    await this.childKernel.initAll(context);
    await this.adapter.init(
      (paused) => context.commands.dispatch('app.setPauseReason', { reason: 'PORTAL', active: paused }),
      (muted) => context.session.updateSettings({ portalMuted: muted }),
    );

    const loaded = await this.storage.load();
    if (typeof location !== 'undefined' && loaded.slices?.webgpu === undefined &&
        new URLSearchParams(location.search).get('hangar') === 'webgpu') {
      loaded.slices = { ...loaded.slices, webgpu: true };
    }
    if ('replaceSaveData' in context.session) {
      (context.session as { replaceSaveData: (d: typeof loaded) => void }).replaceSaveData(loaded);
    }
    if (this.adapter.isMuted()) {
      context.session.updateSettings({ portalMuted: true });
    }
    context.snapshots.current.bestLapSec = loaded.bestLapSec;
    context.snapshots.current.bestRaceSec = loaded.bestRaceSec;
    context.events.emit('storage.loaded', loaded);

    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      const onVis = () => {
        context.commands.dispatch('app.setPauseReason', {
          reason: 'DOCUMENT_HIDDEN',
          active: document.hidden,
        });
      };
      const onBlur = () => {
        context.commands.dispatch('app.setPauseReason', { reason: 'WINDOW_BLUR', active: true });
      };
      const onFocus = () => {
        context.commands.dispatch('app.setPauseReason', { reason: 'WINDOW_BLUR', active: false });
      };
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('blur', onBlur);
      window.addEventListener('focus', onFocus);
      this.domCleanup.push(
        () => document.removeEventListener('visibilitychange', onVis),
        () => window.removeEventListener('blur', onBlur),
        () => window.removeEventListener('focus', onFocus),
      );
    }

    const persistNow = () => {
      void this.storage.save(context.session.getSaveData()).then((ok) => {
        context.events.emit('storage.saved', { ok });
      });
    };

    this.unsubs.push(
      context.events.on('application.ready', () => {
        this.adapter.loadingReady();
        context.events.emit('portal.ready', {
          portal: this.adapter.name,
          supportsAds: this.adapter.supportsAds,
          supportsCloudSave: this.adapter.supportsCloudSave,
        });
      }),
      context.events.on('race.started', ({ fullBoostGranted }) => {
        this.adapter.gameplayStart();
        if (fullBoostGranted) persistNow();
      }),
      context.events.on('phase.changed', ({ from, to }) => {
        if (to === 'MENU' && from !== 'LOADING') this.adapter.gameplayStop();
        if (from === 'CRASHED' && to === 'RACING') this.adapter.gameplayStart();
      }),
      context.events.on('race.finished', () => {
        this.adapter.gameplayStop();
        persistNow();
        if (this.adapter.supportsAds) {
          void this.ads.runInterstitial(
            this.adapter,
            'between_races',
            () => context.commands.dispatch('app.setPauseReason', { reason: 'ADVERTISEMENT', active: true }),
            () => context.commands.dispatch('app.setPauseReason', { reason: 'ADVERTISEMENT', active: false }),
          );
        }
      }),
      context.events.on('race.crashed', () => {
        this.adapter.gameplayStop();
        persistNow();
      }),
      context.events.on('lap.completed', () => persistNow()),
      context.events.on('pickup.paid', persistNow),
      context.events.on('progress.saved',persistNow),
      context.events.on('setup.changed', persistNow),
      context.events.on('slice.changed', persistNow),
      context.events.on('audio.settingsChanged', () => persistNow()),
      context.events.on('track.selected', () => persistNow()),
      context.events.on('craft.selected', ({ unlocked }) => {
        if (unlocked) persistNow();
      }),
      context.events.on('craft.unlocked', () => persistNow()),
      context.events.on('difficulty.selected', () => persistNow()),
      context.events.on('leaderboard.updated', () => persistNow()),
      context.commands.handle('app.requestReward', ({ type }) => {
        context.events.emit('reward.requested', { type });
        void this.ads.runRewarded(
          this.adapter,
          type,
          () => {
            context.commands.dispatch('app.setPauseReason', { reason: 'ADVERTISEMENT', active: true });
            context.events.emit('ad.started', { kind: 'rewarded', placement: type });
          },
          (token) => {
            context.commands.dispatch('app.setPauseReason', { reason: 'ADVERTISEMENT', active: false });
            context.events.emit('ad.completed', { kind: 'rewarded', placement: type, rewarded: true });
            if (type === 'repair') {
              context.events.emit('reward.repairGranted', {
                amount: GAMEPLAY_CONFIG.repairRestoreAmount,
                rewardId: token,
              });
            } else {
              context.events.emit('reward.fullBoostGranted', { rewardId: token });
              persistNow();
            }
          },
          (reason) => {
            context.commands.dispatch('app.setPauseReason', { reason: 'ADVERTISEMENT', active: false });
            context.events.emit('ad.failed', { kind: 'rewarded', placement: type, reason });
          },
        );
      }),
    );
  }

  getAdapter(): PortalAdapter {
    return this.adapter;
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    for (const fn of this.domCleanup) fn();
    this.unsubs = [];
    this.domCleanup = [];
    this.childKernel.disposeAll();
    this.adapter.dispose();
  }
}
