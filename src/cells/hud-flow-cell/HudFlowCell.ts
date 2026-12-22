import { sliceEnabled, sliceIds } from '../../kernel/SliceSwitches';
import { SliceControlsCell, featureMarkup } from './children/slice-controls-cell';
import { raceSpec, PHYSICS_CONFIG } from '../../config/gameConfig';
import { getTrackConfig, circuits } from '../../config/trackLayoutConfig';
import type { Cell, CellContext, CellHierarchyNode } from '../../contracts/kernel';
import type { GamePhase, QualityTier } from '../../contracts/simulation';
import { ChildKernel } from '../../kernel/ChildKernel';
import { formatRaceTime } from '../../shared/utils/poolAndTime';
import manifest from './cell.manifest.json';
import { GarageHangarChildCell, garageMarkup } from './children/garage-hangar-cell';
import { LeaderboardRetentionChildCell } from './children/leaderboard-retention-cell';
import { MinimapTelemetryChildCell } from './children/minimap-telemetry-cell';
import { launchGrid } from './LaunchGrid';
import './styles/hud.css';
import './styles/evolution.css';

export class HudFlowCell implements Cell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private root!: HTMLElement;

  private readonly childKernel = new ChildKernel<CellContext>(manifest.id, 'parent', manifest);
  private readonly controls = new SliceControlsCell();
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
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private lastRenderedSpeed = -1;
  private lastRenderedShield = -1;
  private lastRenderedBoost = -1;
  private lastRenderedLap = '';
  private lastRenderedPos = '';
  private lastRenderedTime = '';
  private pickupBar!: HTMLElement;
  private dodgeBar!: HTMLElement;
  private dodgeCount!: HTMLElement;
  private dodgeBest!: HTMLElement;
  private speedCount!: HTMLElement;
  private healthCount!: HTMLElement;
  private bestCount!: HTMLElement;

  private touchState = { left: false, right: false, boost: false, brake: false };
  private unsubs: (() => void)[] = [];
  private domCleanup: (() => void)[] = [];

  create(): void {
    this.childKernel.register(this.controls);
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
        <div class="pickup-bar hidden" data-testid="dodge-bar">
          <div class="speed-count"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 2 21l10-5 10 5z"/></svg>
            <span data-testid="dodge-label">DODGED</span><b data-testid="dodged-count">0</b></div>
          <div class="best-count" data-testid="dodge-best"></div>
        </div>
        <div class="pickup-bar" data-testid="pickup-bar">
          <div class="speed-count"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 3h6l7 9-7 9H1l7-9zM11 3h6l7 9-7 9h-6l7-9z"/></svg>
            <span>SPEED</span><b data-testid="speed-count"></b></div>
          <div class="health-count"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 1h8v7h7v8h-7v7H8v-7H1V8h7z"/></svg>
            <span>HEALTH</span><b data-testid="health-count"></b></div>
          <div class="best-count hidden" data-testid="speed-best"></div>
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

      <div class="drive-state" data-testid="drive-state"></div>
      <div class="touch-controls hidden" data-testid="touch-controls">
        <button type="button" class="touch-btn touch-left" data-testid="touch-left" aria-label="Steer left">‹</button>
        <button type="button" class="touch-btn touch-right" data-testid="touch-right" aria-label="Steer right">›</button>
        <button type="button" class="touch-btn touch-brake" data-testid="touch-brake">DRIFT</button>
        <button type="button" class="touch-btn touch-boost" data-testid="touch-boost">BOOST</button>
      </div>

      ${launchGrid}

      ${garageMarkup}

      <div class="overlay-screen centered hidden" data-testid="screen-leaderboard">
        <div class="glass-panel modal-wide">
          <h2 class="brand-title">RANKINGS</h2>
          <div class="tabs rank-tabs">
            <button type="button" data-testid="rank-circuit">CIRCUIT</button>
            <button type="button" data-testid="rank-endless">ENDLESS</button>
            <button type="button" data-testid="rank-dodge">DODGE</button>
          </div>
          <div class="setting-row" style="padding-top:2px;">
            <label for="opt-callsign">Pilot Callsign</label>
            <input id="opt-callsign" data-testid="opt-callsign" type="text" maxlength="10" placeholder="Optional" class="callsign-input" />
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
            <div class="stat-box"><div class="stat-label">COINS EARNED</div><div class="stat-value" data-testid="res-credits">+0</div></div>
          </div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-finish-retry">RACE AGAIN</button>
            <button type="button" class="btn-secondary" data-testid="btn-finish-menu">MAIN MENU</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen centered hidden" data-testid="screen-settings">
        <div class="glass-panel options">
          <h2 class="brand-title">SETTINGS</h2>
          <div class="tabs">
            <button type="button" data-tab="general" data-testid="settings-general">GENERAL</button>
            <button type="button" data-tab="features" data-testid="settings-features" title="Change game features from the main menu">GAME FEATURES</button>
          </div>
          ${featureMarkup}
          <div class="general-settings">
          <div class="setting-row">
            <label for="pilot-name">Player name <small> · all ships</small></label>
            <input class="callsign-input" id="pilot-name" data-testid="pilot-name" type="text" autocomplete="off" maxlength="10" placeholder="Slipvolt Racing" />
          </div>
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
          </div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-testid="btn-close-settings" aria-label="Close settings">DONE</button>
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
    this.dodgeBar = q('[data-testid="dodge-bar"]');
    this.dodgeCount = q('[data-testid="dodged-count"]');
    this.dodgeBest = q('[data-testid="dodge-best"]');
    this.pickupBar = q('[data-testid="pickup-bar"]');
    this.speedCount = q('[data-testid="speed-count"]');
    this.healthCount = q('[data-testid="health-count"]');
    this.bestCount = q('[data-testid="speed-best"]');
    this.posPillEl = q('[data-testid="hud-pos"]');
    this.timePillEl = q('[data-testid="hud-time"]');
    this.toastEl = q('[data-testid="hud-toast"]');
    this.btnMuteEl = q<HTMLButtonElement>('[data-testid="btn-mute"]');

    const bindClick = (sel: string, fn: () => void) => {
      const el = q(sel);
      el.addEventListener('click', fn);
      this.domCleanup.push(() => el.removeEventListener('click', fn));
    };

    bindClick('[data-testid="btn-endless"]', () => this.ctx.commands.dispatch('app.startRace', {endless: true}));
    const hasDodge = sliceIds.includes('dodge-traffic');
    if (hasDodge) {
      bindClick('[data-testid="btn-dodge"]', () => this.ctx.commands.dispatch('app.startRace', {endless:true, dodge:true}));
    } else {
      q('[data-testid="btn-dodge"]').remove();
      q('[data-testid="rank-dodge"]').remove();
    }
    bindClick('[data-testid="btn-race-now"]', () => this.ctx.commands.dispatch('app.startRace', {}));
    const cycleTrack = (dir: -1 | 1) => {
      const curId = this.ctx.snapshots.current.trackId;
      const TRACK_CATALOG=circuits(this.ctx.snapshots.current.rules);
      const idx = Math.max(0, TRACK_CATALOG.findIndex((t) => t.id === curId));
      const next = TRACK_CATALOG[(idx + dir + TRACK_CATALOG.length) % TRACK_CATALOG.length]!;
      this.ctx.commands.dispatch('app.selectTrack', { trackId: next.id });
    };
    bindClick('[data-testid="btn-prev-track"]', () => cycleTrack(-1));
    bindClick('[data-testid="btn-next-track"]', () => cycleTrack(1));
    bindClick('[data-testid="btn-diff-cycle"]', () => this.garageChild.cycleDifficulty());
    this.garageChild.attach(this.garageModal);
    bindClick('[data-testid="btn-open-garage"]', () => this.garageChild.open());
    const boards = (['circuit','endless','dodge'] as const).filter(mode => mode !== 'dodge' || hasDodge);
    const ranks = (mode: typeof boards[number]) => {
      for (const id of boards) q('[data-testid="rank-' + id + '"]').setAttribute('aria-pressed', String(mode === id));
      this.leaderboardChild.renderLeaderboard(q('[data-testid="leaderboard-list"]'), mode);
    };
    for (const mode of boards) bindClick('[data-testid="rank-' + mode + '"]', () => ranks(mode));
    bindClick('[data-testid="btn-open-leaderboard"]', () => {
      ranks('circuit');
      this.leaderboardModal.classList.remove('hidden');
    });
    bindClick('[data-testid="btn-close-leaderboard"]', () => this.leaderboardModal.classList.add('hidden'));
    bindClick('[data-testid="btn-menu-full-boost"]', () => this.ctx.commands.dispatch('app.requestReward', { type: 'fullBoost' }));
    this.controls.attach(this.settingsModal);
    const openSettings = () => {
      this.controls.show();
      this.settingsModal.classList.remove('hidden');
    };
    bindClick('[data-testid="btn-open-settings"]', openSettings);
    bindClick('[data-testid="btn-pause-settings"]', openSettings);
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

    const optCallsign = q<HTMLInputElement>('[data-testid="opt-callsign"]');
    const pilot=q<HTMLInputElement>('[data-testid="pilot-name"]');
    const syncName=()=>{
      const d=this.ctx.session.getSaveData();
      pilot.value=optCallsign.value=d.pilotNamed?d.callsign??'':'';
    };
    for(const input of [optCallsign,pilot]){
      const change=()=>{
        this.ctx.commands.dispatch('app.setCallsign',{callsign:input.value});
        syncName();
      };
      input.addEventListener('change',change);
      this.domCleanup.push(()=>input.removeEventListener('change',change));
    }
    syncName();
    this.unsubs.push(this.ctx.events.on('storage.loaded',syncName),
      this.ctx.events.on('leaderboard.updated',syncName));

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

    const bindTouchBtn = (sel: string, key: keyof typeof this.touchState) => {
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
    bindTouchBtn('[data-testid="touch-brake"]', 'brake');
    if (typeof window !== 'undefined') {
      const onResize = () => this.syncVisibility(this.ctx.snapshots.current.phase);
      const onKey = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement && e.key!=='Escape') return;
        if (this.root.querySelector("dialog[open]") || e.repeat || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
        if (this.garageChild.isOpen) {
          this.garageChild.key(e);
          return;
        }
        const open = [this.settingsModal, this.leaderboardModal].find(m => !m.classList.contains('hidden'));
        if (open) {
          if (e.code === 'Escape') {
            e.preventDefault();
            open.classList.add('hidden');
          }
          return;
        }
        if (this.ctx.snapshots.current.phase !== 'MENU') return;
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
          cycleTrack(e.code === 'ArrowLeft' ? -1 : 1);
        }
        if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
          this.ctx.commands.dispatch('app.startRace', {});
        }
      };
      window.addEventListener('resize', onResize);
      window.addEventListener('keydown', onKey, true);
      this.domCleanup.push(() => window.removeEventListener('keydown', onKey, true), () => window.removeEventListener('resize', onResize));
    }
  }

  private bindEvents(): void {
    this.unsubs.push(
      this.ctx.events.on('phase.changed', ({ to }) => {
        if (to !== 'MENU') this.garageChild.close();
        this.syncVisibility(to);
        if (to === 'MENU') this.syncMenuStats();
        if (to === 'COUNTDOWN') this.syncTelemetryDom();
      }),
      this.ctx.events.on('race.reset', () => {
        this.root.querySelector('[data-testid="touch-brake"]')!.textContent =
          this.ctx.snapshots.current.rules.drift ? 'DRIFT' : 'BRAKE';
        this.resetRun();
        this.toastEl.classList.add('hidden');
        if (this.ctx.snapshots.current.phase === 'MENU') this.syncMenuStats();
      }),
      this.ctx.events.on('countdown.tick', ({ label }) => { this.countdownEl.textContent = label; }),
      this.ctx.events.on('traffic.hit', ({damage,lostPoints}) => {
        const points = lostPoints ? '−' + lostPoints + ' POINT' : 'NO POINT';
        const shield = damage > 0 ? ' · −' + Math.ceil(damage) + ' SHIELD' : '';
        this.showToast('HIT  ' + points + shield);
      }),
      this.ctx.events.on('race.started', ({ fullBoostGranted }) => this.showToast(fullBoostGranted ? 'GO! FULL BOOST ACTIVE' : 'GO!')),
      this.ctx.events.on('portal.ready', ({ supportsAds }) => {
        this.portalSupportsAds = supportsAds;
        this.root.querySelector('[data-testid="btn-menu-full-boost"]')?.classList.toggle('hidden', !supportsAds);
      }),
      this.ctx.events.on('setup.changed', () => this.syncMenuStats()),
      this.ctx.events.on('slice.changed', () => this.syncMenuStats()),
      this.ctx.events.on('endless.advanced', ({trackId}) => {
        this.showToast('∞  ' + getTrackConfig(trackId).name.toUpperCase());
      }),
      this.ctx.events.on('course.changed', () => this.syncMenuStats()),
      this.ctx.events.on('track.selected', () => this.syncMenuStats()),
      this.ctx.events.on('track.ready', () => this.syncMenuStats()),
      this.ctx.events.on('craft.selected', () => this.syncMenuStats()),
      this.ctx.events.on('progress.saved', () => this.syncMenuStats()),
      this.ctx.events.on('craft.unlocked', () => this.syncMenuStats()),
      this.ctx.events.on('difficulty.selected', () => this.syncMenuStats()),
      this.ctx.events.on('storage.loaded', (save) => {
        const s = save.settings;
        const optMusic = this.root.querySelector<HTMLInputElement>('[data-testid="opt-music"]');
        const optSfx = this.root.querySelector<HTMLInputElement>('[data-testid="opt-sfx"]');
        const optQuality = this.root.querySelector<HTMLSelectElement>('[data-testid="opt-quality"]');
        const optShake = this.root.querySelector<HTMLInputElement>('[data-testid="opt-shake"]');
        const optReduced = this.root.querySelector<HTMLInputElement>('[data-testid="opt-reduced"]');
        if (optMusic) optMusic.value = String(s.musicVolume);
        if (optSfx) optSfx.value = String(s.sfxVolume);
        if (optQuality) optQuality.value = s.qualityTier;
        if (optShake) optShake.checked = s.cameraShake;
        if (optReduced) optReduced.checked = s.reducedMotion;
        this.btnMuteEl.textContent = s.muted ? 'MUTE: ON' : 'MUTE: OFF';
        this.syncMenuStats();
      }),
      this.ctx.events.on('audio.settingsChanged', (s) => {
        this.btnMuteEl.textContent = s.muted ? 'MUTE: ON' : 'MUTE: OFF';
        this.syncMenuStats();
      }),
      this.ctx.events.on('pause.changed', ({ paused, reasons }) => {
        if (!paused) return;
        const el = this.root.querySelector('[data-testid="pause-reason-text"]');
        if (el) el.textContent = reasons.join(' · ').replaceAll('_', ' ');
      }),
      this.ctx.events.on('race.finished', ({ elapsedTimeSec, bestLapSec, creditsEarned }) => {
        const snap = this.ctx.snapshots.current;
        if(!snap.solo&&snap.career===undefined) this.leaderboardChild.recordFinish(elapsedTimeSec, bestLapSec);
        this.minimapChild.syncFinishSubtitle();
        this.root.querySelector('[data-testid="res-time"]')!.textContent = formatRaceTime(elapsedTimeSec);
        this.root.querySelector('[data-testid="res-best-lap"]')!.textContent = bestLapSec ? formatRaceTime(bestLapSec) : '—';
        this.root.querySelector('[data-testid="res-score"]')!.textContent = String(snap.score);
        this.root.querySelector('[data-testid="res-credits"]')!.textContent = `+${creditsEarned}`;
      }),
      this.ctx.events.on('race.crashed', ({ reason }) => {
        const snap = this.ctx.snapshots.current;
        this.root.querySelector('[data-testid="crash-reason-text"]')!.textContent = reason;
        const canRepair = this.portalSupportsAds && !snap.repairUsedThisRace;
        this.root.querySelector('[data-testid="btn-crash-repair"]')?.classList.toggle('hidden', !canRepair);
      }),
      this.ctx.events.on('reward.repairGranted', () => {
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
        if (!this.ctx.snapshots.current.rules.padRepair) {
          this.showToast('HEALTH PICKUP');
          return;
        }
        this.showToast(shieldGain > 0 ? `SHIELD REPAIRED +${Math.round(shieldGain)}` : 'SHIELD FULL');
      }),
    );
  }

  private syncVisibility(phase: GamePhase): void {
    this.root.dataset.phase = phase;
    if (phase !== 'RACING') {
      this.touchState = { left: false, right: false, brake: false, boost: false };
      this.touchLayer.querySelectorAll('.active').forEach(el => el.classList.remove('active'));
    }
    if (phase !== 'PAUSED' && phase !== 'MENU') this.settingsModal.classList.add('hidden');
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
    this.root.querySelector('[data-testid="dodge-label"]')!.textContent =
      sliceEnabled(save.slices,'dodge-penalty') ? 'SCORE' : 'DODGED';
    const trackCfg = getTrackConfig(this.ctx.snapshots.current.trackId);
    this.root.querySelector('[data-testid="menu-track-name"]')!.textContent = trackCfg.name.toUpperCase();
    this.root.querySelector('[data-testid="menu-track-sub"]')!.textContent = trackCfg.subtitle;
    const TRACK_CATALOG=circuits(this.ctx.snapshots.current.rules);
    this.root.querySelector('.circuit-no em')!.textContent='/ '+String(TRACK_CATALOG.length).padStart(2,'0');
    const index = TRACK_CATALOG.indexOf(trackCfg) + 1;
    this.root.querySelector('[data-testid="menu-index"]')!.textContent = String(index).padStart(2, '0');
    this.root.querySelector('[data-testid="menu-distance"]')!.textContent = (this.ctx.snapshots.current.trackLength / 1000).toFixed(2) + ' KM';
    const record = save.leaderboard?.find(e => e.trackId === trackCfg.id);
    this.root.querySelector('[data-testid="menu-best-race"]')!.textContent = record ? formatRaceTime(record.timeSec) : '—';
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

  runStage(stage: string): void {
    if (stage !== 'hud') return;
    const snap = this.ctx.snapshots.current;
    if (snap.phase === 'RACING' || snap.phase === 'COUNTDOWN') {
      this.syncTelemetryDom();
      this.minimapChild.syncRaceDots();
    }
  }

  private syncTelemetryDom(): void {
    const snap = this.ctx.snapshots.current;
    const state = snap.ship.drifting ? 'DRIFT  + BOOST' : snap.ship.drafting ? 'SLIPSTREAM' : snap.ship.boosting ? 'BOOST' : '';
    const drive = this.root.querySelector('[data-testid="drive-state"]')!;
    if (drive.textContent !== state) drive.textContent = state;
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

    const shieldPct = Math.round(100 * snap.ship.shield / raceSpec(snap).shieldCapacity);
    if (shieldPct !== this.lastRenderedShield) {
      this.lastRenderedShield = shieldPct;
      this.shieldBarEl.style.width = `${shieldPct}%`;
      this.root.querySelector('[data-testid="shield-pct"]')!.textContent = `${shieldPct}%`;
    }

    const c = snap.pickups;
    const speed = snap.endless ? String(c.totalSpeed) : c.speed + '/' + c.speedPads;
    const health = snap.endless ? String(c.totalHealth) : c.health + '/' + c.healthPads;
    if (this.speedCount.textContent !== speed) this.speedCount.textContent = speed;
    if (this.healthCount.textContent !== health) this.healthCount.textContent = health;
    const save = this.ctx.session.getSaveData();
    const dodge = snap.endless && snap.rules.dodgeMode;
    this.pickupBar.classList.toggle('hidden', dodge || !sliceEnabled(save.slices,'pickupHud'));
    this.dodgeBar.classList.toggle('hidden', !dodge);
    if (dodge) {
      if (this.dodgeCount.textContent !== String(snap.dodgeScore)) this.dodgeCount.textContent = String(snap.dodgeScore);
      const high = sliceEnabled(save.slices,'endlessRanks') ? 'BEST ' + (save.dodgeRanks?.[0]?.dodges ?? 0) : '';
      this.dodgeBest.classList.toggle('hidden', !high);
      if (this.dodgeBest.textContent !== high) this.dodgeBest.textContent = high;
    }
    const best = snap.endless && sliceEnabled(save.slices, 'endlessRanks')
      ? 'BEST ' + (save.endlessRanks?.[0]?.speed ?? 0) : '';
    if (this.bestCount.textContent !== best) {
      this.bestCount.classList.toggle('hidden', !best);
      this.bestCount.textContent = best;
    }

    const lapStr = snap.endless ? '∞  ' + snap.lap : `LAP ${snap.lap}/${snap.totalLaps}`;
    if (lapStr !== this.lastRenderedLap) {
      this.lastRenderedLap = lapStr;
      this.raceHud.classList.toggle('solo', snap.endless);
      this.lapPillEl.textContent = lapStr;
    }

    const posStr = snap.solo?'TIME TRIAL':snap.endless ? getTrackConfig(snap.trackId).name.toUpperCase() : `POS ${snap.position}/${snap.rivals.length + 1}`;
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
