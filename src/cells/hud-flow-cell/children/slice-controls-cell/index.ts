import type { CellContext, SubCell } from '../../../../contracts/kernel';
import {
  setupDefaults, sliceAvailable, switchIds, slicePreference, slices, type SlicePreferences,
} from '../../../../kernel/SliceSwitches';
import manifest from './cell.manifest.json';
import './controls.css';

const groups = Array.from(new Set(switchIds.map(id => slices[id]!.group))).sort();
const rows = groups.map(group => {
  const ids = switchIds.filter(id => slices[id]!.group === group);
  return `<section data-group="${group}">
    <h3>${group} <span data-count></span></h3>
    <div class="feature-rows">${ids.map(id => {
      const spec = slices[id]!;
      return `<label class="feature-row">
        <span>${spec.label}<small>${spec.hint}</small></span>
        <input type="checkbox" role="switch" aria-label="${spec.label}" data-testid="opt-${id}" data-slice="${id}" />
      </label>`;
    }).join('')}</div>
  </section>`;
}).join('');

export const featureMarkup = `
  <div class="playstyles hidden" data-testid="feature-grid">
    <div class="setup-bar">
      <div class="slots" role="group" aria-label="Saved playstyles">
        <button type="button" data-setup="A" data-testid="setup-A">SETUP A</button>
        <button type="button" data-setup="B" data-testid="setup-B">SETUP B</button>
      </div>
      <select data-testid="feature-filter" aria-label="Feature group">
        <option value="">All features</option>${groups.map(group=>`<option>${group}</option>`).join('')}
      </select>
      <button type="button" data-testid="setup-reset">Reset</button>
    </div>
    <div class="setup-note" role="status"></div>
    <div class="feature-grid">${rows}</div>
  </div>`;

export class SliceControlsCell implements SubCell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private root!: HTMLElement;
  private undo?: SlicePreferences;
  private readonly off: (()=>void)[] = [];

  init(ctx: CellContext): void { this.ctx = ctx; }

  attach(root: HTMLElement): void {
    this.root = root;
    root.addEventListener('click', this.onClick);
    root.addEventListener('change', this.onChange);
    this.off.push(
      this.ctx.events.on('slice.changed', () => this.sync()),
      this.ctx.events.on('setup.changed', () => this.sync()),
    );
  }

  private onClick = (ev: MouseEvent) => {
    const button = (ev.target as Element).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const {tab, setup, testid} = button.dataset;
    if (tab) this.show(tab === 'features');
    if (setup === 'A' || setup === 'B') {
      if ((this.ctx.session.getSaveData().setup ?? 'A') === setup) return;
      this.undo = undefined;
      this.ctx.commands.dispatch('app.useSetup', {setup});
    }
    if (testid === 'setup-reset') {
      const {setup:slot = 'A', slices:prefs} = this.ctx.session.getSaveData();
      const replace = this.undo ?? setupDefaults(slot);
      this.undo = this.undo ? undefined : {...prefs};
      this.ctx.commands.dispatch('app.useSetup', {setup: slot, replace});
    }
  };

  private onChange = (ev: Event) => {
    const input = ev.target as HTMLInputElement;
    if (input.dataset.testid === 'feature-filter') {
      this.root.querySelectorAll<HTMLElement>('[data-group]').forEach(section =>
        section.classList.toggle('hidden', !!input.value && section.dataset.group !== input.value));
      this.root.querySelector<HTMLElement>('.feature-grid')!.scrollTop = 0;
      return;
    }
    const id = input.dataset.slice;
    if (id && !input.disabled) {
      this.undo = undefined;
      this.ctx.commands.dispatch('app.setSlice', {id, enabled: input.checked});
    }
  };

  show(features = false): void {
    const locked = this.ctx.snapshots.current.phase !== 'MENU';
    this.root.querySelector<HTMLButtonElement>('[data-tab="features"]')!.disabled = locked;
    this.root.querySelector('.playstyles')!.classList.toggle('hidden', !features);
    this.root.querySelector('.general-settings')!.classList.toggle('hidden', features);
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach(b =>
      b.setAttribute('aria-pressed', String((b.dataset.tab === 'features') === features)));
    if (features) this.sync();
  }

  private sync(): void {
    const {slices:prefs, setup = 'A'} = this.ctx.session.getSaveData();
    this.root.querySelectorAll<HTMLButtonElement>('[data-setup]').forEach(btn =>
      btn.setAttribute('aria-pressed', String(btn.dataset.setup === setup)));
    this.root.querySelector('[data-testid="setup-reset"]')!.textContent = this.undo ? 'Undo' : 'Reset';
    this.root.querySelector('.setup-note')!.textContent = this.undo
      ? 'Setup ' + setup + ' reset. Undo before your next change.'
      : 'Changes save to ' + setup + '. Both setups share your garage, coins and records.';
    this.root.querySelectorAll<HTMLElement>('[data-group]').forEach(group => {
      const boxes = group.querySelectorAll<HTMLInputElement>('[data-slice]');
      let active = 0;
      for (const box of Array.from(boxes)) {
        const id = box.dataset.slice!;
        const spec = slices[id]!;
        box.disabled = !sliceAvailable(prefs, id);
        box.checked = slicePreference(prefs, id);
        if (!box.disabled && box.checked) active++;
        box.closest('label')!.querySelector('small')!.textContent = box.disabled
          ? 'Requires ' + slices[spec.requires!]!.label + '. Your choice is saved.'
          : spec.hint;
      }
      group.querySelector('[data-count]')!.textContent = active + ' / ' + boxes.length;
    });
  }

  dispose(): void {
    this.root?.removeEventListener('click', this.onClick);
    this.root?.removeEventListener('change', this.onChange);
    for (const off of this.off.splice(0)) off();
  }
}
