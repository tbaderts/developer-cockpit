import type { CockpitEvent, EventType } from '../../src/shared/types/events';

/** Stands in for `window.cockpit.events`: `send` delivers an event as the main process would. */
export function fakeEvents() {
  const listeners = new Set<(event: CockpitEvent) => void>();
  return {
    listeners,
    subscribe: (listener: (event: CockpitEvent) => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    send: (type: EventType, payload: unknown = {}) => listeners.forEach((l) => l({ type, timestamp: Date.now(), payload })),
  };
}
