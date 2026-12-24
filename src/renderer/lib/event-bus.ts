import type { CockpitEvent, EventType } from '@shared/types/events';

type EventHandler = (event: CockpitEvent) => void;

/** `window.cockpit.events.subscribe`: calls the listener for each event, returns a function that stops it. */
type Subscribe = (listener: EventHandler) => () => void;

export class EventBus {
  private listeners = new Map<EventType | '*', Set<EventHandler>>();
  private unsubscribe: (() => void) | null = null;

  /** True while the bus receives the events of the main process. */
  get connected(): boolean {
    return this.unsubscribe !== null;
  }

  /** Starts receiving events. A second call replaces the first subscription, so no event arrives twice. */
  connect(subscribe: Subscribe): void {
    this.unsubscribe?.();
    this.unsubscribe = subscribe((event) => this.emit(event));
    this.emitStatus();
  }

  disconnect(): void {
    if (!this.unsubscribe) return;
    this.unsubscribe();
    this.unsubscribe = null;
    this.emitStatus();
  }

  private emitStatus(): void {
    this.emit({ type: 'connection:status', timestamp: Date.now(), payload: { connected: this.connected } });
  }

  on(type: EventType | '*', handler: EventHandler): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(handler);
    return () => {
      this.listeners.get(type)?.delete(handler);
    };
  }

  private emit(event: CockpitEvent): void {
    this.listeners.get(event.type)?.forEach((h) => h(event));
    this.listeners.get('*')?.forEach((h) => h(event));
  }

  /** Test-only: delivers an event as if the main process had sent it. */
  emitForTest(event: CockpitEvent): void {
    this.emit(event);
  }
}

export const eventBus = new EventBus();
