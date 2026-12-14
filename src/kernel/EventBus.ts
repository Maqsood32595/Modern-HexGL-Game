import type { GameCommands, GameEvents } from '../contracts/eventsAndPortal';
import type { TypedCommandBus, TypedEventBus } from '../contracts/kernel';

type Handler<T> = (payload: T) => void | Promise<void>;

export class EventBus implements TypedEventBus {
  private readonly listeners = new Map<keyof GameEvents, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(event: K, handler: (payload: GameEvents[K]) => void): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    const wrapped = handler as Handler<unknown>;
    bucket.add(wrapped);
    return () => {
      bucket?.delete(wrapped);
    };
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) return;
    for (const fn of [...bucket]) {
      fn(payload);
    }
  }

  listenerCount(): number {
    let total = 0;
    for (const bucket of this.listeners.values()) {
      total += bucket.size;
    }
    return total;
  }

  clear(): void {
    this.listeners.clear();
  }
}

export class CommandBus implements TypedCommandBus {
  private readonly handlers = new Map<keyof GameCommands, Handler<unknown>>();

  handle<K extends keyof GameCommands>(
    cmd: K,
    handler: (payload: GameCommands[K]) => void | Promise<void>,
  ): () => void {
    const wrapped = handler as Handler<unknown>;
    this.handlers.set(cmd, wrapped);
    return () => {
      if (this.handlers.get(cmd) === wrapped) {
        this.handlers.delete(cmd);
      }
    };
  }

  dispatch<K extends keyof GameCommands>(cmd: K, payload: GameCommands[K]): void {
    const fn = this.handlers.get(cmd);
    if (fn) {
      void fn(payload);
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
