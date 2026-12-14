import { CRAFT_CATALOG, DIFFICULTY_PROFILES, getCraftSpec } from '../../../../config/gameConfig';
import type { CellContext, SubCell } from '../../../../contracts/kernel';
import type { DifficultyTier } from '../../../../contracts/simulation';
import manifest from './cell.manifest.json';

const DIFF_ORDER: readonly DifficultyTier[] = ['normal', 'hard', 'expert'];

export class GarageHangarChildCell implements SubCell<CellContext> {
  readonly manifest = manifest;
  private ctx!: CellContext;

  init(context: CellContext): void {
    this.ctx = context;
  }

  cycleDifficulty(): void {
    const cur = this.ctx.snapshots.current.difficulty;
    const idx = Math.max(0, DIFF_ORDER.indexOf(cur));
    const next = DIFF_ORDER[(idx + 1) % DIFF_ORDER.length]!;
    this.ctx.commands.dispatch('app.selectDifficulty', { difficulty: next });
  }

  renderGarageGrid(container: HTMLElement): void {
    const save = this.ctx.session.getSaveData();
    const unlocked = new Set(save.unlockedCrafts ?? ['hex-mk1f']);
    const activeId = this.ctx.snapshots.current.craftId;
    const credits = save.credits;

    const credEl = this.ctx.rootElement.querySelector('[data-testid="garage-credits"]');
    if (credEl) credEl.textContent = `${credits} CR`;

    container.innerHTML = CRAFT_CATALOG.map((c) => {
      const isUnlocked = unlocked.has(c.id);
      const isSelected = c.id === activeId;
      const canBuy = credits >= c.unlockCost;
      const accentHex = `#${c.accentHex.toString(16).padStart(6, '0')}`;
      const btnText = isSelected ? 'EQUIPPED' : isUnlocked ? 'SELECT' : `UNLOCK (${c.unlockCost} CR)`;
      const btnDisabled = isSelected || (!isUnlocked && !canBuy) ? 'disabled' : '';
      return `
        <div class="craft-card ${isSelected ? 'selected' : ''}" data-craft-id="${c.id}" style="border-left: 3px solid ${accentHex};">
          <div class="craft-card-head">
            <div>
              <div class="craft-card-name">${c.name}</div>
              <div class="craft-card-class">${c.className}</div>
            </div>
            <button type="button" class="craft-action-btn ${isSelected ? 'active' : ''}" data-testid="craft-btn-${c.id}" data-craft-action="${c.id}" ${btnDisabled}>${btnText}</button>
          </div>
          <p class="craft-card-desc">${c.description}</p>
          <div class="craft-bars">
            <div class="craft-bar-row"><span>SPD</span><div class="craft-bar-bg"><div style="width:${c.statBars.speed}%"></div></div><span>${c.statBars.speed}</span></div>
            <div class="craft-bar-row"><span>HND</span><div class="craft-bar-bg"><div style="width:${c.statBars.handling}%"></div></div><span>${c.statBars.handling}</span></div>
            <div class="craft-bar-row"><span>SHD</span><div class="craft-bar-bg"><div style="width:${c.statBars.shield}%"></div></div><span>${c.statBars.shield}</span></div>
          </div>
        </div>
      `;
    }).join('');
  }

  syncMenuLabels(): void {
    const snap = this.ctx.snapshots.current;
    const craft = getCraftSpec(snap.craftId);
    const diff = DIFFICULTY_PROFILES[snap.difficulty];
    const craftEl = this.ctx.rootElement.querySelector('[data-testid="menu-craft-name"]');
    if (craftEl) craftEl.textContent = `${craft.name} · ${craft.className}`;
    const diffBtn = this.ctx.rootElement.querySelector('[data-testid="btn-diff-cycle"]');
    if (diffBtn) diffBtn.textContent = `CLASS: ${diff.label}`;
  }
}
