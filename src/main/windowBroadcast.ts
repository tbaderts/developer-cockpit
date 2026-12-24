import type { BrowserWindow } from 'electron';
import type { CockpitEvent, EventSink } from '../shared/types/events';

/** Preload listens on the same name; it is sandboxed and cannot import this constant. */
const EVENT_CHANNEL = 'cockpit:event';

/**
 * Sends events to the cockpit's own window as Electron messages, so nothing outside the app can listen
 * and several cockpits run side by side (DC-0016). Without a window an event is dropped; the views read
 * their data when they open.
 */
export function windowBroadcast(getWindow: () => BrowserWindow | null): EventSink {
  return {
    broadcast(event: CockpitEvent): void {
      const win = getWindow();
      if (!win || win.isDestroyed()) return;
      try {
        win.webContents.send(EVENT_CHANNEL, event);
      } catch (err) {
        console.warn(`[events] could not send ${event.type}: ${(err as Error).message}`);
      }
    },
  };
}
