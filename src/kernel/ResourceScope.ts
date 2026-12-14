import type { ResourceRegistry } from '../contracts/kernel';

export class ResourceScope implements ResourceRegistry {
  private readonly appDisposables = new Set<() => void>();
  private readonly raceDisposables = new Set<() => void>();

  addDisposable(scope: 'application' | 'race', fn: () => void): () => void {
    const set = scope === 'application' ? this.appDisposables : this.raceDisposables;
    set.add(fn);
    return () => {
      if (set.has(fn)) {
        set.delete(fn);
        fn();
      }
    };
  }

  clearRaceScope(): void {
    for (const fn of [...this.raceDisposables]) {
      this.raceDisposables.delete(fn);
      fn();
    }
  }

  clearAll(): void {
    this.clearRaceScope();
    for (const fn of [...this.appDisposables]) {
      this.appDisposables.delete(fn);
      fn();
    }
  }

  activeCount(scope?: 'application' | 'race'): number {
    if (scope === 'application') return this.appDisposables.size;
    if (scope === 'race') return this.raceDisposables.size;
    return this.appDisposables.size + this.raceDisposables.size;
  }
}
