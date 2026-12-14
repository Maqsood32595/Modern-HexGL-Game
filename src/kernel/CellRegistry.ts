import type { Cell, CellContext } from '../contracts/kernel';

export class CellRegistry {
  private readonly cells = new Map<string, Cell>();

  register(cell: Cell): void {
    if (this.cells.has(cell.manifest.id)) {
      throw new Error(`Duplicate cell registration: ${cell.manifest.id}`);
    }
    this.cells.set(cell.manifest.id, cell);
  }

  get(id: string): Cell {
    const cell = this.cells.get(id);
    if (!cell) {
      throw new Error(`Cell not registered: ${id}`);
    }
    return cell;
  }

  list(): readonly Cell[] {
    return Array.from(this.cells.values());
  }

  createAll(): void {
    for (const cell of this.cells.values()) {
      cell.create();
    }
  }

  async initAll(context: CellContext): Promise<void> {
    for (const cell of this.cells.values()) {
      await cell.init(context);
    }
  }

  async startAll(): Promise<void> {
    for (const cell of this.cells.values()) {
      await cell.start?.();
    }
  }

  resetAllRuns(): void {
    for (const cell of this.cells.values()) {
      cell.resetRun?.();
    }
  }

  pauseAll(): void {
    for (const cell of this.cells.values()) {
      cell.pause?.();
    }
  }

  resumeAll(): void {
    for (const cell of this.cells.values()) {
      cell.resume?.();
    }
  }

  disposeAll(): void {
    for (const cell of [...this.cells.values()].reverse()) {
      cell.dispose?.();
    }
    this.cells.clear();
  }
}
