import { GAMEPLAY_CONFIG, PHYSICS_CONFIG } from '../../config/gameConfig';
import { getTrackConfig, TRACK_CATALOG } from '../../config/trackLayoutConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { CraftId, GamePhase, QualityTier } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import { formatRaceTime } from '../../shared/utils/poolAndTime';
import manifest from './cell.manifest.json';
import { GarageHangarChildCell } from './children/garage-hangar-cell';
import { LeaderboardRetentionChildCell } from './children/leaderboard-retention-cell';
import { MinimapTelemetryChildCell } from './children/minimap-telemetry-cell';
import './styles/hud.css';

export class HudFlowCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private root!: HTMLElement;

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly garageChild = new GarageHangarChildCell();
  private readonly minimapChild = new MinimapTelemetryChildCell();
  private readonly leaderboardChild = new LeaderboardRetentionChildCell();

  private menuScreen!: HTMLElement;
  private garageModal!: HTMLElement;
  private leaderboardModal!: HTMLElement;
  private pauseScreen!: HTMLElement;
  private crashScreen!: HTMLElement;
  private finishScreen!: HTMLElement;
  private settingsModal!: HTMLElement;
  private raceHud!: HTMLElement;
  private touchLayer!: HTMLElement;
  private countdownEl!: HTMLElement;

  private speedValEl!: HTMLElement;
  private boostBarEl!: HTMLElement;
  private shieldBarEl!: HTMLElement;
  private lapPillEl!: HTMLElement;
  private posPillEl!: HTMLElement;
  private timePillEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private btnMuteEl!: HTMLButtonElement;

  private portalSupportsAds = false;
  private countdownRemaining = 0;
  private countdownLastMs: number | null = null;
  private lastTickShown = -1;
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private lastRenderedSpeed = -1;
  private lastRenderedShield = -1;
  private lastRenderedBoost = -1;
  private lastRenderedLap = '';
  private lastRenderedPos = '';
  private lastRenderedTime = '';

  private touchState = { left: false, right: false, boost: false, brake: false };
  private unsubs: (() => void)[] = [];
  private domCleanup: (() => void)[] = [];

  create(): void {
    this.childKernel.register(this.garageChild);
    this.childKernel.register(this.minimapChild);
    this.childKernel.register(this.leaderboardChild);
    this.childKernel.createAll();
  }

  async init(context: CellContext): Promise<void> {
    this.ctx = context;
    this.root = context.rootElement;
    await this.childKernel.initAll(context);
    this.buildDom();
    this.bindEvents();
    this.syncVisibility('MENU');
    this.syncMenuStats();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hud-top-bar hidden" data-testid="race-hud-top">
        <div class="hud-top-left">
          <div class="hud-pill" data-testid="hud-lap">LAP 1/3</div>
          <div class="hud-pill" data-testid="hud-pos">POS 4/4</div>
          <div class="race-minimap-wrap" title="Live Track Radar">
            <svg viewBox="0 0 72 56" class="minimap-svg" data-testid="race-minimap-svg">
              <path d="" fill="none" stroke="rgba(0,240,255,0.45)" stroke-width="2.5" stroke-linejoin="round" data-testid="race-minimap-path" />
              <circle r="2.6" fill="#ff4c29" data-testid="race-minimap-rival-0" cx="36" cy="28" />
              <circle r="2.6" fill="#00e5ff" data-testid="race-minimap-rival-1" cx="36" cy="28" />
              <circle r="2.6" fill="#a855f7" data-testid="race-minimap-rival-2" cx="36" cy="28" />
              <circle r="3.4" fill="#ffffff" stroke="#00f0ff" stroke-width="1.5" data-testid="race-minimap-player" cx="36" cy="28" />
            </svg>
          </div>
        </div>
        <div class="hud-actions">
          <button type="button" class="hud-icon-btn" data-testid="btn-mute">MUTE: OFF</button>
          <button type="button" class="hud-icon-btn" data-testid="btn-pause">PAUSE</button>
        </div>
        <div class="hud-pill" data-testid="hud-time">00:00.00</div>
      </div>

      <div class="hud-toast hidden" data-testid="hud-toast"></div>
      <div class="countdown-banner hidden" data-testid="countdown-banner">3</div>

      <div class="hud-wing-bottom hidden" data-testid="race-hud-bottom">
        <div class="hud-meter-wrap">
          <div class="hud-meter-label"><span>BOOST</span><span data-testid="boost-pct">45%</span></div>
          <div class="hud-meter-track"><div class="hud-meter-fill-boost" data-testid="boost-bar"></div></div>
        </div>
        <div class="hud-speed-ring">
          <div class="hud-speed-val" data-testid="hud-speed">0</div>
          <div class="hud-speed-unit">KM/H</div>
        </div>
        <div class="hud-meter-wrap">
          <div class="hud-meter-label"><span>SHIELD</span><span data-testid="shield-pct">100%</span></div>
          <div class="hud-meter-track"><div class="hud-meter-fill-shield" data-testid="shield-bar"></div></div>
        </div>
      </div>

      <div class="touch-controls hidden" data-testid="touch-controls">
        <button type="button" class="touch-btn touch-left" data-testid="touch-left">LEFT</button>
        <button type="button" class="touch-btn touch-right" data-testid="touch-right">RIGHT</button>
        <button type="button" class="touch-btn touch-boost" data-testid="touch-boost">BOOST</button>
      </div>

      <div class="overlay-screen" data-testid="screen-menu">
        <div class="glass-panel">
          <h1 class="brand-title">HEXGL // FRACTAL</h1>
          <p class="brand-sub" data-testid="menu-craft-name">HEX MKI-F · BALANCED CLASS</p>
          <div class="track-selector">
            <button type="button" class="track-nav-btn" data-testid="btn-prev-track" aria-label="Previous track">&lt;</button>
            <svg viewBox="0 0 72 56" class="menu-minimap-svg" aria-hidden="true">
              <path d="" fill="none" stroke="rgba(0,240,255,0.65)" stroke-width="2.5" stroke-linejoin="round" data-testid="menu-minimap-path" />
              <circle r="3" fill="#ff8a00" data-testid="menu-minimap-dot" cx="36" cy="28" />
            </svg>
            <div class="track-meta">
              <div class="track-title" data-testid="menu-track-name">CITYSCAPE REBORN</div>
              <div class="track-sub" data-testid="menu-track-sub">Golden Dawn Megacity</div>
            </div>
            <button type="button" class="track-nav-btn" data-testid="btn-next-track" aria-label="Next track">&gt;</button>
          </div>
          <div class="stat-grid">
            <div class="stat-box"><div class="stat-label">BEST LAP</div><div class="stat-value" data-testid="menu-best-lap">—</div></div>
            <div class="stat-box"><div class="stat-label">BEST RACE</div><div class="stat-value" data-testid="menu-best-race">—</div></div>
            <div class="stat-box"><div class="stat-label">CREDITS</div><div class="stat-value" data-testid="menu-credits">0</div></div>
            <div class="stat-box"><div class="stat-label">QUALITY</div><div class="stat-value" data-testid="menu-quality">HIGH</div></div>
          </div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-race-now">RACE NOW</button>
            <button type="button" class="btn-secondary hidden" data-testid="btn-menu-full-boost">WATCH AD: START FULL BOOST</button>
            <div class="menu-sub-row">
              <button type="button" class="btn-secondary compact" data-testid="btn-open-garage">GARAGE</button>
              <button type="button" class="btn-secondary compact" data-testid="btn-diff-cycle">CLASS: NORMAL</button>
              <button type="button" class="btn-secondary compact" data-testid="btn-open-leaderboard">RANKS</button>
            </div>
            <button type="button" class="btn-secondary" data-testid="btn-open-settings">SETTINGS</button>
          </div>
          <p class="controls-hint">Steer: A/D or Left/Right · Brake: S/Down · Boost: Space · Pause: Esc/P · Mute: M</p>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-garage">
        <div class="glass-panel modal-wide">
          <div class="modal-header">
            <h2 class="brand-title" style="margin:0;">CRAFT HANGAR</h2>
            <span class="hud-pill" data-testid="garage-credits">0 CR</span>
          </div>
          <div class="garage-grid" data-testid="garage-grid"></div>
          <div class="btn-stack" style="margin-top: 12px;">
            <button type="button" class="btn-primary" data-testid="btn-close-garage">DONE</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-leaderboard">
        <div class="glass-panel modal-wide">
          <h2 class="brand-title">TOP PILOTS</h2>
          <div class="setting-row" style="padding-top:2px;">
            <label for="opt-callsign">Pilot Callsign</label>
            <input id="opt-callsign" data-testid="opt-callsign" type="text" maxlength="10" value="ACE-01" class="callsign-input" />
          </div>
          <div class="lb-list" data-testid="leaderboard-list"></div>
          <div class="btn-stack" style="margin-top: 12px;">
            <button type="button" class="btn-primary" data-testid="btn-close-leaderboard">DONE</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-pause">
        <div class="glass-panel">
          <h2 class="brand-title">PAUSED</h2>
          <p class="brand-sub" data-testid="pause-reason-text">RACE SUSPENDED</p>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-resume">RESUME</button>
            <button type="button" class="btn-secondary" data-testid="btn-pause-restart">RESTART RACE</button>
            <button type="button" class="btn-secondary" data-testid="btn-pause-settings">SETTINGS</button>
            <button type="button" class="btn-secondary" data-testid="btn-pause-menu">MAIN MENU</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-crash">
        <div class="glass-panel">
          <h2 class="brand-title" style="color: var(--danger);">SHIP DESTROYED</h2>
          <p class="brand-sub" data-testid="crash-reason-text">SHIELD DEPLETED</p>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-crash-retry">RACE AGAIN</button>
            <button type="button" class="btn-secondary hidden" data-testid="btn-crash-repair">WATCH AD: REPAIR &amp; CONTINUE</button>
            <button type="button" class="btn-secondary" data-testid="btn-crash-menu">MAIN MENU</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-finish">
        <div class="glass-panel">
          <h2 class="brand-title">RACE COMPLETE</h2>
          <p class="brand-sub" data-testid="res-subtitle">CITYSCAPE REBORN · 3 LAPS FINISHED</p>
          <div class="stat-grid">
            <div class="stat-box"><div class="stat-label">FINAL TIME</div><div class="stat-value" data-testid="res-time">00:00.00</div></div>
            <div class="stat-box"><div class="stat-label">BEST LAP</div><div class="stat-value" data-testid="res-best-lap">—</div></div>
            <div class="stat-box"><div class="stat-label">COMBO SCORE</div><div class="stat-value" data-testid="res-score">0</div></div>
            <div class="stat-box"><div class="stat-label">CREDITS EARNED</div><div class="stat-value" data-testid="res-credits">+0</div></div>
          </div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-finish-retry">RACE AGAIN</button>
            <button type="button" class="btn-secondary" data-testid="btn-finish-menu">MAIN MENU</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-settings">
        <div class="glass-panel">
          <h2 class="brand-title">SETTINGS</h2>
          <div class="setting-row">
            <label for="opt-music">Music Volume</label>
            <input id="opt-music" data-testid="opt-music" type="range" min="0" max="1" step="0.05" value="0.65" />
          </div>
          <div class="setting-row">
            <label for="opt-sfx">SFX Volume</label>
            <input id="opt-sfx" data-testid="opt-sfx" type="range" min="0" max="1" step="0.05" value="0.78" />
          </div>
          <div class="setting-row">
            <label for="opt-quality">Graphics Quality</label>
            <select id="opt-quality" data-testid="opt-quality">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high" selected>High</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="opt-shake">Camera Shake</label>
            <input id="opt-shake" data-testid="opt-shake" type="checkbox" checked />
          </div>
          <div class="setting-row">
            <label for="opt-reduced">Reduced Motion</label>
            <input id="opt-reduced" data-testid="opt-reduced" type="checkbox" />
          </div>
          <div class="btn-stack" style="margin-top: 12px;">
            <button type="button" class="btn-primary" data-testid="btn-close-settings">DONE</button>
          </div>
        </div>
      </div>
    `;

    const q = <T extends HTMLElement>(sel: string) => this.root.querySelector<T>(sel)!;
    this.menuScreen = q('[data-testid="screen-menu"]');
    this.garageModal = q('[data-testid="screen-garage"]');
    this.leaderboardModal = q('[data-testid="screen-leaderboard"]');
    this.pauseScreen = q('[data-testid="screen-pause"]');
    this.crashScreen = q('[data-testid="screen-crash"]');
    this.finishScreen = q('[data-testid="screen-finish"]');
    this.settingsModal = q('[data-testid="screen-settings"]');
    this.raceHud = q('[data-testid="race-hud-top"]');
    this.touchLayer = q('[data-testid="touch-controls"]');
    this.countdownEl = q('[data-testid="countdown-banner"]');
    this.speedValEl = q('[data-testid="hud-speed"]');
    this.boostBarEl = q('[data-testid="boost-bar"]');
    this.shieldBarEl = q('[data-testid="shield-bar"]');
    this.lapPillEl = q('[data-testid="hud-lap"]');
    this.posPillEl = q('[data-testid="hud-pos"]');
    this.timePillEl = q('[data-testid="hud-time"]');
    this.toastEl = q('[data-testid="hud-toast"]');
    this.btnMuteEl = q<HTMLButtonElement>('[data-testid="btn-mute"]');

    const bindClick = (sel: string, fn: () => void) => {
      const el = q(sel);
      el.addEventListener('click', fn);
      this.domCleanup.push(() => el.removeEventListener('click', fn));
    };

    bindClick('[data-testid="btn-race-now"]', () => this.ctx.commands.dispatch('app.startRace', {}));
    const cycleTrack = (dir: -1 | 1) => {
      const curId = this.ctx.snapshots.current.trackId;
      const idx = Math.max(0, TRACK_CATALOG.findIndex((t) => t.id === curId));
      const next = TRACK_CATALOG[(idx + dir + TRACK_CATALOG.length) % TRACK_CATALOG.length]!;
      this.ctx.commands.dispatch('app.selectTrack', { trackId: next.id });
    };
    bindClick('[data-testid="btn-prev-track"]', () => cycleTrack(-1));
    bindClick('[data-testid="btn-next-track"]', () => cycleTrack(1));
    bindClick('[data-testid="btn-diff-cycle"]', () => this.garageChild.cycleDifficulty());
    bindClick('[data-testid="btn-open-garage"]', () => {
      this.garageChild.renderGarageGrid(q('[data-testid="garage-grid"]'));
      this.garageModal.classList.remove('hidden');
    });
    bindClick('[data-testid="btn-close-garage"]', () => this.garageModal.classList.add('hidden'));
    bindClick('[data-testid="btn-open-leaderboard"]', () => {
      this.leaderboardChild.renderLeaderboard(q('[data-testid="leaderboard-list"]'));
      this.leaderboardModal.classList.remove('hidden');
    });
    bindClick('[data-testid="btn-close-leaderboard"]', () => this.leaderboardModal.classList.add('hidden'));
    bindClick('[data-testid="btn-menu-full-boost"]', () => this.ctx.commands.dispatch('app.requestReward', { type: 'fullBoost' }));
    bindClick('[data-testid="btn-open-settings"]', () => this.settingsModal.classList.remove('hidden'));
    bindClick('[data-testid="btn-pause-settings"]', () => this.settingsModal.classList.remove('hidden'));
    bindClick('[data-testid="btn-close-settings"]', () => this.settingsModal.classList.add('hidden'));
    bindClick('[data-testid="btn-pause"]', () => this.ctx.commands.dispatch('app.togglePause', { reason: 'USER' }));
    bindClick('[data-testid="btn-mute"]', () => {
      const m = this.ctx.session.getSaveData().settings.muted;
      this.ctx.commands.dispatch('app.updateSettings', { muted: !m });
    });
    bindClick('[data-testid="btn-resume"]', () => this.ctx.commands.dispatch('app.setPauseReason', { reason: 'USER', active: false }));
    bindClick('[data-testid="btn-pause-restart"]', () => this.ctx.commands.dispatch('app.restartRace', {}));
    bindClick('[data-testid="btn-pause-menu"]', () => this.ctx.commands.dispatch('app.returnToMenu', {}));
    bindClick('[data-testid="btn-crash-retry"]', () => this.ctx.commands.dispatch('app.restartRace', {}));
    bindClick('[data-testid="btn-crash-repair"]', () => this.ctx.commands.dispatch('app.requestReward', { type: 'repair' }));
    bindClick('[data-testid="btn-crash-menu"]', () => this.ctx.commands.dispatch('app.returnToMenu', {}));
    bindClick('[data-testid="btn-finish-retry"]', () => this.ctx.commands.dispatch('app.restartRace', {}));
    bindClick('[data-testid="btn-finish-menu"]', () => this.ctx.commands.dispatch('app.returnToMenu', {}));

    const garageGridEl = q('[data-testid="garage-grid"]');
    const onGarageClick = (e: Event) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-craft-action]');
      if (!btn) return;
      const cid = btn.dataset.craftAction as CraftId | undefined;
      if (!cid) return;
      const unlocked = new Set(this.ctx.session.getSaveData().unlockedCrafts ?? ['hex-mk1f']);
      if (unlocked.has(cid)) {
        this.ctx.commands.dispatch('app.selectCraft', { craftId: cid });
      } else {
        this.ctx.commands.dispatch('app.unlockCraft', { craftId: cid });
      }
      this.garageChild.renderGarageGrid(garageGridEl);
    };
    garageGridEl.addEventListener('click', onGarageClick);
    this.domCleanup.push(() => garageGridEl.removeEventListener('click', onGarageClick));

    const optCallsign = q<HTMLInputElement>('[data-testid="opt-callsign"]');
    const onCallsign = () => this.ctx.commands.dispatch('app.setCallsign', { callsign: optCallsign.value });
    optCallsign.addEventListener('change', onCallsign);
    this.domCleanup.push(() => optCallsign.removeEventListener('change', onCallsign));

    const optMusic = q<HTMLInputElement>('[data-testid="opt-music"]');
    const optSfx = q<HTMLInputElement>('[data-testid="opt-sfx"]');
    const optQuality = q<HTMLSelectElement>('[data-testid="opt-quality"]');
    const optShake = q<HTMLInputElement>('[data-testid="opt-shake"]');
    const optReduced = q<HTMLInputElement>('[data-testid="opt-reduced"]');

    optMusic.addEventListener('input', () => this.ctx.commands.dispatch('app.updateSettings', { musicVolume: Number(optMusic.value) }));
    optSfx.addEventListener('input', () => this.ctx.commands.dispatch('app.updateSettings', { sfxVolume: Number(optSfx.value) }));
    optQuality.addEventListener('change', () => this.ctx.commands.dispatch('app.setQualityTier', { tier: optQuality.value as QualityTier }));
    optShake.addEventListener('change', () => this.ctx.commands.dispatch('app.updateSettings', { cameraShake: optShake.checked }));
    optReduced.addEventListener('change', () => this.ctx.commands.dispatch('app.updateSettings', { reducedMotion: optReduced.checked }));

    const bindTouchBtn = (sel: string, key: 'left' | 'right' | 'boost') => {
      const btn = q<HTMLButtonElement>(sel);
      const down = (e: PointerEvent) => {
        e.preventDefault();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Safe in synthetic browser tests
        }
        this.touchState[key] = true;
        btn.classList.add('active');
        this.ctx.commands.dispatch('app.touchInput', { ...this.touchState });
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        this.touchState[key] = false;
        btn.classList.remove('active');
        this.ctx.commands.dispatch('app.touchInput', { ...this.touchState });
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      this.domCleanup.push(
        () => btn.removeEventListener('pointerdown', down),
        () => btn.removeEventListener('pointerup', up),
        () => btn.removeEventListener('pointercancel', up),
      );
    };
    bindTouchBtn('[data-testid="touch-left"]', 'left');
    bindTouchBtn('[data-testid="touch-right"]', 'right');
    bindTouchBtn('[data-testid="touch-boost"]', 'boost');
  }

  private bindEvents(): void {
    this.unsubs.push(
      this.ctx.commands.handle('app.startRace', () => this.beginRaceCountdown(false)),
      this.ctx.commands.handle('app.restartRace', () => this.beginRaceCountdown(true)),
      this.ctx.commands.handle('app.returnToMenu', () => {
        this.ctx.commands.dispatch('app.setPauseReason', { reason: 'USER', active: false });
        this.ctx.resources.clearRaceScope();
        if ('resetRaceState' in this.ctx.snapshots) {
          (this.ctx.snapshots as { resetRaceState: () => void }).resetRaceState();
        }
        this.resetRun();
        this.transitionPhase('MENU');
        this.ctx.events.emit('race.reset', { reason: 'menu' });
        this.syncMenuStats();
      }),
      this.ctx.commands.handle('app.forcePhaseForTest', ({ phase, shield, elapsedTimeSec, lap }) => {
        const snap = this.ctx.snapshots.current;
        if (shield !== undefined) snap.ship.shield = shield;
        if (elapsedTimeSec !== undefined) snap.elapsedTimeSec = elapsedTimeSec;
        if (lap !== undefined) snap.lap = lap;
        this.transitionPhase(phase);
        if (phase === 'CRASHED') {
          snap.crashReason = 'SHIELD_DEPLETED';
          this.ctx.events.emit('race.crashed', { reason: snap.crashReason, elapsedTimeSec: snap.elapsedTimeSec });
        } else if (phase === 'FINISHED') {
          this.ctx.events.emit('race.finished', { elapsedTimeSec: snap.elapsedTimeSec, bestLapSec: snap.bestLapSec, creditsEarned: snap.creditsEarned });
        }
      }),
      this.ctx.events.on('portal.ready', ({ supportsAds }) => {
        this.portalSupportsAds = supportsAds;
        this.root.querySelector('[data-testid="btn-menu-full-boost"]')?.classList.toggle('hidden', !supportsAds);
      }),
      this.ctx.events.on('track.selected', () => this.syncMenuStats()),
      this.ctx.events.on('track.ready', () => this.syncMenuStats()),
      this.ctx.events.on('craft.selected', () => {
        this.syncMenuStats();
        if (!this.garageModal.classList.contains('hidden')) {
          this.garageChild.renderGarageGrid(this.root.querySelector('[data-testid="garage-grid"]')!);
        }
      }),
      this.ctx.events.on('craft.unlocked', ({ craftId }) => {
        this.showToast(`UNLOCKED ${craftId.toUpperCase()}`);
        this.syncMenuStats();
      }),
      this.ctx.events.on('difficulty.selected', () => this.syncMenuStats()),
      this.ctx.events.on('storage.loaded', (save) => {
        const s = save.settings;
        const optMusic = this.root.querySelector<HTMLInputElement>('[data-testid="opt-music"]');
        const optSfx = this.root.querySelector<HTMLInputElement>('[data-testid="opt-sfx"]');
        const optQuality = this.root.querySelector<HTMLSelectElement>('[data-testid="opt-quality"]');
        const optShake = this.root.querySelector<HTMLInputElement>('[data-testid="opt-shake"]');
        const optReduced = this.root.querySelector<HTMLInputElement>('[data-testid="opt-reduced"]');
        const optCallsign = this.root.querySelector<HTMLInputElement>('[data-testid="opt-callsign"]');
        if (optMusic) optMusic.value = String(s.musicVolume);
        if (optSfx) optSfx.value = String(s.sfxVolume);
        if (optQuality) optQuality.value = s.qualityTier;
        if (optShake) optShake.checked = s.cameraShake;
        if (optReduced) optReduced.checked = s.reducedMotion;
        if (optCallsign && save.callsign) optCallsign.value = save.callsign;
        this.btnMuteEl.textContent = s.muted ? 'MUTE: ON' : 'MUTE: OFF';
        this.syncMenuStats();
      }),
      this.ctx.events.on('audio.settingsChanged', (s) => {
        this.btnMuteEl.textContent = s.muted ? 'MUTE: ON' : 'MUTE: OFF';
        this.syncMenuStats();
      }),
      this.ctx.events.on('pause.changed', ({ paused, reasons }) => {
        const curPhase = this.ctx.snapshots.current.phase;
        if (paused && (curPhase === 'RACING' || curPhase === 'COUNTDOWN')) {
          this.transitionPhase('PAUSED');
          const el = this.root.querySelector('[data-testid="pause-reason-text"]');
          if (el) el.textContent = `PAUSED (${reasons.join(', ')})`;
        } else if (!paused && curPhase === 'PAUSED') {
          this.transitionPhase(this.countdownRemaining > 0 ? 'COUNTDOWN' : 'RACING');
        }
      }),
      this.ctx.events.on('race.finished', ({ elapsedTimeSec, bestLapSec, creditsEarned }) => {
        const snap = this.ctx.snapshots.current;
        this.leaderboardChild.recordFinish(elapsedTimeSec, bestLapSec);
        this.minimapChild.syncFinishSubtitle();
        this.root.querySelector('[data-testid="res-time"]')!.textContent = formatRaceTime(elapsedTimeSec);
        this.root.querySelector('[data-testid="res-best-lap"]')!.textContent = bestLapSec ? formatRaceTime(bestLapSec) : '—';
        this.root.querySelector('[data-testid="res-score"]')!.textContent = String(snap.score);
        this.root.querySelector('[data-testid="res-credits"]')!.textContent = `+${creditsEarned}`;
        this.transitionPhase('RESULTS');
      }),
      this.ctx.events.on('race.crashed', ({ reason }) => {
        const snap = this.ctx.snapshots.current;
        this.root.querySelector('[data-testid="crash-reason-text"]')!.textContent = reason;
        const canRepair = this.portalSupportsAds && !snap.repairUsedThisRace;
        this.root.querySelector('[data-testid="btn-crash-repair"]')?.classList.toggle('hidden', !canRepair);
        this.transitionPhase('CRASHED');
      }),
      this.ctx.events.on('reward.repairGranted', () => {
        this.transitionPhase('RACING');
        this.showToast('SHIELD REPAIRED — BACK IN RACE');
      }),
      this.ctx.events.on('lap.completed', ({ lap, lapTimeSec, cleanLap }) => {
        this.showToast(`LAP ${lap} COMPLETE · ${formatRaceTime(lapTimeSec)}${cleanLap ? ' · CLEAN' : ''}`);
      }),
      this.ctx.events.on('ship.nearMiss', ({ combo, points }) => {
        this.showToast(`NEAR MISS x${combo} +${points}`);
      }),
      this.ctx.events.on('track.boostPad', ({ chain }) => {
        if (chain >= 2) this.showToast(`BOOST CHAIN x${chain}`);
      }),
      this.ctx.events.on('track.repairPad', ({ shieldGain }) => {
        this.showToast(shieldGain > 0 ? `SHIELD REPAIRED +${Math.round(shieldGain)}` : 'SHIELD FULL');
      }),
    );
  }

  private beginRaceCountdown(isRestart: boolean): void {
    this.ctx.pause.clearReason('USER');
    this.ctx.resources.clearRaceScope();
    if ('resetRaceState' in this.ctx.snapshots) {
      (this.ctx.snapshots as { resetRaceState: () => void }).resetRaceState();
    }
    this.ctx.events.emit('race.reset', { reason: isRestart ? 'restart' : 'menu' });
    this.countdownRemaining = GAMEPLAY_CONFIG.countdownSeconds;
    this.countdownLastMs = null;
    this.lastTickShown = -1;
    this.transitionPhase('COUNTDOWN');
    this.syncTelemetryDom();
    this.countdownEl.classList.remove('hidden');
  }

  private transitionPhase(next: GamePhase): void {
    const prev = this.ctx.snapshots.current.phase;
    if (prev !== next) {
      this.ctx.snapshots.current.phase = next;
      this.ctx.events.emit('phase.changed', { from: prev, to: next });
    }
    this.syncVisibility(next);
  }

  private syncVisibility(phase: GamePhase): void {
    this.root.dataset.phase = phase;
    const inRace = phase === 'RACING' || phase === 'COUNTDOWN' || phase === 'PAUSED';
    const bottomWing = this.root.querySelector('[data-testid="race-hud-bottom"]');
    this.raceHud.classList.toggle('hidden', !inRace);
    bottomWing?.classList.toggle('hidden', !inRace);

    const isTouchOrSmall = typeof window !== 'undefined' && (window.innerWidth <= 920 || navigator.maxTouchPoints > 0);
    this.touchLayer.classList.toggle('hidden', !(phase === 'RACING' && isTouchOrSmall));

    this.menuScreen.classList.toggle('hidden', phase !== 'MENU');
    this.pauseScreen.classList.toggle('hidden', phase !== 'PAUSED');
    this.crashScreen.classList.toggle('hidden', phase !== 'CRASHED');
    this.finishScreen.classList.toggle('hidden', phase !== 'RESULTS' && phase !== 'FINISHED');
    this.countdownEl.classList.toggle('hidden', phase !== 'COUNTDOWN');
  }

  private syncMenuStats(): void {
    const save = this.ctx.session.getSaveData();
    const trackCfg = getTrackConfig(this.ctx.snapshots.current.trackId);
    this.root.querySelector('[data-testid="menu-track-name"]')!.textContent = trackCfg.name.toUpperCase();
    this.root.querySelector('[data-testid="menu-track-sub"]')!.textContent = trackCfg.subtitle;
    this.root.querySelector('[data-testid="menu-best-lap"]')!.textContent = save.bestLapSec ? formatRaceTime(save.bestLapSec) : '—';
    this.root.querySelector('[data-testid="menu-best-race"]')!.textContent = save.bestRaceSec ? formatRaceTime(save.bestRaceSec) : '—';
    this.root.querySelector('[data-testid="menu-credits"]')!.textContent = String(save.credits);
    this.root.querySelector('[data-testid="menu-quality"]')!.textContent = save.settings.qualityTier.toUpperCase();
    this.garageChild.syncMenuLabels();
    this.minimapChild.syncMenuPreview();
  }

  private showToast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeoutId) clearTimeout(this.toastTimeoutId);
    this.toastTimeoutId = setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimeoutId = null;
    }, 1800);
  }

  runStage(stage: string, dt: number): void {
    if (stage !== 'hud') return;
    const snap = this.ctx.snapshots.current;

    if (snap.phase === 'COUNTDOWN' && !this.ctx.pause.isPaused()) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const wallDt =
        this.countdownLastMs === null ? Math.min(0.25, dt) : Math.min(0.5, (nowMs - this.countdownLastMs) / 1000);
      this.countdownLastMs = nowMs;
      this.countdownRemaining = Math.max(0, this.countdownRemaining - wallDt);
      const ceilSec = Math.ceil(this.countdownRemaining);
      if (ceilSec !== this.lastTickShown) {
        this.lastTickShown = ceilSec;
        const label = ceilSec > 0 ? String(ceilSec) : 'GO!';
        this.countdownEl.textContent = label;
        this.ctx.events.emit('countdown.tick', { remaining: ceilSec, label });
      }
      if (this.countdownRemaining <= 0) {
        this.countdownLastMs = null;
        const hadFullBoost = this.ctx.session.getSaveData().pendingFullBoost;
        if (hadFullBoost) {
          this.ctx.session.updateSaveData((d) => {
            d.pendingFullBoost = false;
          });
        }
        this.transitionPhase('RACING');
        this.ctx.events.emit('race.started', { fullBoostGranted: hadFullBoost });
        this.showToast(hadFullBoost ? 'GO! FULL BOOST ACTIVE' : 'GO!');
      }
    } else if (snap.phase === 'PAUSED') {
      this.countdownLastMs = null;
    }

    if (snap.phase === 'RACING' || snap.phase === 'COUNTDOWN') {
      this.syncTelemetryDom();
      this.minimapChild.syncRaceDots();
    }
  }

  private syncTelemetryDom(): void {
    const snap = this.ctx.snapshots.current;
    const dispSpeed = Math.round(snap.ship.speed * PHYSICS_CONFIG.displayedSpeedFactor);
    if (dispSpeed !== this.lastRenderedSpeed) {
      this.lastRenderedSpeed = dispSpeed;
      this.speedValEl.textContent = String(dispSpeed);
    }

    const boostPct = Math.round(snap.ship.boost);
    if (boostPct !== this.lastRenderedBoost) {
      this.lastRenderedBoost = boostPct;
      this.boostBarEl.style.width = `${boostPct}%`;
      this.root.querySelector('[data-testid="boost-pct"]')!.textContent = `${boostPct}%`;
    }

    const shieldPct = Math.round(Math.min(100, snap.ship.shield));
    if (shieldPct !== this.lastRenderedShield) {
      this.lastRenderedShield = shieldPct;
      this.shieldBarEl.style.width = `${shieldPct}%`;
      this.root.querySelector('[data-testid="shield-pct"]')!.textContent = `${Math.round(snap.ship.shield)}%`;
    }

    const lapStr = `LAP ${snap.lap}/${snap.totalLaps}`;
    if (lapStr !== this.lastRenderedLap) {
      this.lastRenderedLap = lapStr;
      this.lapPillEl.textContent = lapStr;
    }

    const posStr = `POS ${snap.position}/${snap.rivals.length + 1}`;
    if (posStr !== this.lastRenderedPos) {
      this.lastRenderedPos = posStr;
      this.posPillEl.textContent = posStr;
    }

    const timeStr = formatRaceTime(snap.elapsedTimeSec);
    if (timeStr !== this.lastRenderedTime) {
      this.lastRenderedTime = timeStr;
      this.timePillEl.textContent = timeStr;
    }
  }

  resetRun(): void {
    this.touchState = { left: false, right: false, boost: false, brake: false };
    this.lastRenderedSpeed = -1;
    this.lastRenderedShield = -1;
    this.lastRenderedBoost = -1;
    this.lastRenderedLap = '';
    this.lastRenderedPos = '';
    this.lastRenderedTime = '';
    this.childKernel.resetAllRuns();
  }

  getHierarchy(): CellHierarchyNode {
    return this.childKernel.buildHierarchyNode();
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    for (const fn of this.domCleanup) fn();
    if (this.toastTimeoutId) clearTimeout(this.toastTimeoutId);
    this.unsubs = [];
    this.domCleanup = [];
    this.childKernel.disposeAll();
    this.root.innerHTML = '';
  }
}
