// Menu markup is kept separate from the telemetry render path.
const icons = {
  next: '<path d="m8 4 8 8-8 8"/>',
  prev: '<path d="m16 4-8 8 8 8"/>',
  start: '<path d="m3 4 7 8-7 8m10-16 7 8-7 8"/>',
  hangar: '<path d="M12 2 2 19l10-4 10 4L12 2Zm0 13v-5M3 9l2-3m16 3-2-3"/>',
  trophy: '<path d="M7 4h10v6a5 5 0 0 1-10 0V4Zm0 2H3q0 6 4.5 6M17 6h4q0 6-4.5 6M12 15v5m-4 0h8"/>',
  credit: '<path d="m12 2 9 5v10l-9 5-9-5V7zM15 9h-5l-2 6h6"/>',
  levels: '<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  timer: '<circle cx="12" cy="14" r="7.8"/><path d="M10 2h4m-2 4V2m0 12 3-4m3-2 2-2"/>',
  swap: '<path d="M3 9h17l-4-4m5 10H4l4 4"/>',
};
function glyph(name: keyof typeof icons) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`;
}

export const launchGrid = `
<div class="launch" data-testid="screen-menu">
  <div class="tools">
    <span class="credits">${glyph('credit')} <b data-testid="menu-credits">0</b> COINS</span>
    <button type="button" class="prefs" data-testid="btn-open-settings" aria-label="Settings">${glyph('levels')}<span>SETTINGS</span></button>
  </div>
  <div class="grid-panel">
    <h1 class="wordmark" aria-label="HexGL Evolution">
      <svg viewBox="0 0 436 80" aria-hidden="true" fill="currentColor">
        <g transform="translate(21 0) skewX(-15)">
          <path d="M0 0h23v29h34V0h23v80H57V50H23v30H0zM88 0h74v19h-51v11h43v18h-43v13h51v19H88zM166 0h28l17 23 18-23h27l-31 39 32 41h-29l-18-24-18 24h-28l33-41zM272 0h66v19h-54l-5 5v32l5 5h32V49h-21V32h43v48h-66l-16-16V16zM346 0h23v60h47v20h-70z"/>
        </g>
      </svg>
      <span><i></i>EVOLUTION<i></i></span>
    </h1>
    <section class="circuit" aria-label="Circuit selector">
      <div class="circuit-head">
        <span class="circuit-no">CIRCUIT <b data-testid="menu-index">01</b><em>/ 04</em></span>
        <div class="arrows">
          <button type="button" data-testid="btn-prev-track" aria-label="Previous track">${glyph('prev')}</button>
          <button type="button" data-testid="btn-next-track" aria-label="Next track">${glyph('next')}</button>
        </div>
      </div>
      <div class="course" aria-live="polite">
        <div>
          <div class="track-title" data-testid="menu-track-name">CITYSCAPE REBORN</div>
          <div class="track-sub" data-testid="menu-track-sub">Golden Dawn Megacity</div>
          <div class="course-facts"><span data-testid="menu-distance"></span><i></i>3 LAPS<i></i>4 PILOTS</div>
        </div>
        <svg viewBox="0 0 72 56" class="course-map" aria-hidden="true">
          <path d="" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" data-testid="menu-minimap-path"/>
          <circle r="3.2" fill="#ff673f" stroke="white" stroke-width="1.1" data-testid="menu-minimap-dot" cx="36" cy="28"/>
        </svg>
      </div>
      <div class="class-row">
        <button type="button" data-testid="btn-diff-cycle" title="Cycle difficulty">CLASS: EASY</button>
        ${glyph('swap')}
        <div class="personal">${glyph('timer')} BEST <b data-testid="menu-best-race">—</b></div>
      </div>
    </section>
    <div class="modes">
    <button type="button" class="launch-race" data-testid="btn-race-now">
      <span>START RACE</span>${glyph('start')}
    </button>
    <button type="button" class="launch-race loop" data-testid="btn-endless" title="All four tracks • Keep playing for a personal best">
      <svg viewBox="0 0 32 16" aria-hidden="true"><path d="M16 8C11 1 9 2 7 2A6 6 0 0 0 7 14C11 14 13 11 16 8S21 2 25 2A6 6 0 1 1 25 14C21 14 19 11 16 8Z"/></svg>
      <span data-testid="endless-title">ENDLESS</span>
    </button>
    </div>
    <button type="button" class="btn-secondary hidden" data-testid="btn-menu-full-boost">WATCH AD FOR FULL BOOST</button>
    <div class="secondary">
      <button type="button" data-testid="btn-open-garage">${glyph('hangar')} GARAGE</button>
      <button type="button" data-testid="btn-open-leaderboard">${glyph('trophy')} RANKINGS</button>
    </div>
  </div>
  <div class="craft-tag">${glyph('hangar')}<span data-testid="menu-craft-name"></span></div>
  <footer class="grid-footer">
    <span><kbd>A</kbd><kbd>D</kbd> Steer</span>
    <span><kbd>S</kbd> Brake / Drift</span>
    <span><kbd>Space</kbd> Boost</span>
    <span><kbd>Esc</kbd> Pause</span>
    <span><kbd>M</kbd> Mute</span>
    <span class="quality"><i></i><b data-testid="menu-quality">HIGH</b> QUALITY</span>
  </footer>
</div>`;
