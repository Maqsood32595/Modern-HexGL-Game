import type { CellContext, SubCell } from '../../../../contracts/kernel';
import { sliceAvailable, sliceIds, slicePreference, slices } from '../../../../kernel/SliceSwitches';
import manifest from './cell.manifest.json';
import './controls.css';

export const featureMarkup = `
  <div class="feature-grid hidden" data-testid="feature-grid">
    ${sliceIds.map(id => `<label class="feature-row">
      <span>${slices[id]!.label}<small>${slices[id]!.hint}</small></span>
      <input type="checkbox" role="switch" aria-label="${slices[id]!.label}" data-testid="opt-${id}" data-slice="${id}" />
    </label>`).join('')}
  </div>`;

export class SliceControlsCell implements SubCell {
  readonly manifest = manifest;
  private ctx!: CellContext;
  private root!: HTMLElement;
  private off?: () => void;

  init(ctx: CellContext): void { this.ctx = ctx; }

  attach(root: HTMLElement): void {
    this.root = root;
    root.addEventListener('click', this.onClick);
    root.addEventListener('change', this.onChange);
    this.off = this.ctx.events.on('slice.changed', () => this.sync());
  }

  private onClick = (ev: MouseEvent) => {
    const button = (ev.target as Element).closest<HTMLElement>('[data-tab]');
    if (button) this.show(button.dataset.tab === 'features');
  };

  private onChange = (ev: Event) => {
    const input = ev.target as HTMLInputElement;
    const id = sliceIds.find(key => key === input.dataset.slice);
    if (!id) return;
    this.ctx.commands.dispatch('app.setSlice', {id, enabled: input.checked});
    this.sync();
  };

  show(features = false): void {
    const duringRace = this.ctx.snapshots.current.phase !== 'MENU';
    this.root.querySelector<HTMLButtonElement>('[data-tab="features"]')!.disabled = duringRace;
    this.root.querySelector('.feature-grid')!.classList.toggle('hidden', !features);
    this.root.querySelector('.general-settings')!.classList.toggle('hidden', features);
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach(b =>
      b.setAttribute('aria-pressed', String((b.dataset.tab === 'features') === features)));
    this.sync();
  }

  private sync(): void {
    const prefs = this.ctx.session.getSaveData().slices;
    for (const id of sliceIds) {
      const box = this.root.querySelector<HTMLInputElement>('[data-slice="' + id + '"]')!;
      box.disabled = !sliceAvailable(prefs, id);
      box.checked = slicePreference(prefs, id);
    }
  }

  dispose(): void {
    this.root?.removeEventListener('click', this.onClick);
    this.root?.removeEventListener('change', this.onChange);
    this.off?.();
  }
}
