import type { CellHierarchyNode, CellManifest, FractalCellLevel, SubCell } from '../contracts/kernel';

/**
 * Reusable manifest-driven sub-kernel enabling the Fractal Kernel Child / Grandchild pattern.
 * Root Kernel stops recursion at Parent cell manifests; each Parent mounts its Children,
 * and each Child mounts its Grandchildren, preserving strict sibling isolation.
 */
export class ChildKernel<TScopedCtx> {
  private readonly subCells: SubCell<TScopedCtx>[] = [];
  private readonly byId = new Map<string, SubCell<TScopedCtx>>();

  constructor(
    private readonly ownerId: string,
    private readonly ownerLevel: FractalCellLevel = 'parent',
    private readonly ownerManifest?: CellManifest,
  ) {}

  register<T extends SubCell<TScopedCtx>>(child: T): T {
    if (this.byId.has(child.manifest.id)) {
      throw new Error(`Duplicate child cell "${child.manifest.id}" inside "${this.ownerId}"`);
    }
    this.byId.set(child.manifest.id, child);
    this.subCells.push(child);
    return child;
  }

  get<T extends SubCell<TScopedCtx>>(id: string): T | undefined {
    return this.byId.get(id) as T | undefined;
  }

  list(): readonly SubCell<TScopedCtx>[] {
    return this.subCells;
  }

  createAll(): void {
    for (const c of this.subCells) {
      c.create?.();
    }
  }

  async initAll(scopedContext: TScopedCtx): Promise<void> {
    for (const c of this.subCells) {
      await c.init?.(scopedContext);
    }
  }

  async startAll(): Promise<void> {
    for (const c of this.subCells) {
      await c.start?.();
    }
  }

  pauseAll(): void {
    for (const c of this.subCells) {
      c.pause?.();
    }
  }

  resumeAll(): void {
    for (const c of this.subCells) {
      c.resume?.();
    }
  }

  resetAllRuns(): void {
    for (const c of this.subCells) {
      c.resetRun?.();
    }
  }

  disposeAll(): void {
    for (let i = this.subCells.length - 1; i >= 0; i--) {
      this.subCells[i]!.dispose?.();
    }
    this.subCells.length = 0;
    this.byId.clear();
  }

  buildHierarchyNode(): CellHierarchyNode {
    return {
      id: this.ownerId,
      level: this.ownerLevel,
      parentCell: this.ownerManifest?.parentCell,
      owns: this.ownerManifest?.owns ?? [],
      children: this.subCells.map((c) =>
        c.getSubTree
          ? c.getSubTree()
          : {
              id: c.manifest.id,
              level: (c.manifest.level as FractalCellLevel | undefined) ?? (this.ownerLevel === 'parent' ? 'child' : 'grandchild'),
              parentCell: c.manifest.parentCell ?? this.ownerId,
              owns: c.manifest.owns,
              children: [],
            },
      ),
    };
  }
}
