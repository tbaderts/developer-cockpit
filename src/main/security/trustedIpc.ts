import type { IpcMain, IpcMainInvokeEvent, WebContents } from 'electron';
import { isOwnPage } from './navigation';

/** What a `register…Ipc` function gets: `handle` only, so a channel cannot bypass the check with `on`. */
export type TrustedIpc = Pick<IpcMain, 'handle'>;

/** True if the call comes from the cockpit's own page, in the top frame of the main window. */
export function isOwnPageCall(event: IpcMainInvokeEvent, mainWindow: WebContents | undefined, pageUrl: string): boolean {
  const frame = event.senderFrame; // null when the page that called is gone
  return mainWindow !== undefined && event.sender === mainWindow && frame !== null && frame.parent === null && isOwnPage(frame.url, pageUrl);
}

/**
 * An `ipcMain` whose handlers run only for trusted callers (DC-0014). Every channel is registered
 * through it, so a new channel is covered without a check of its own. A refused call rejects: the
 * channels share no result type that could carry the refusal.
 */
export function trustedIpc(ipcMain: IpcMain, isTrusted: (event: IpcMainInvokeEvent) => boolean): TrustedIpc {
  return {
    handle: (channel, listener) =>
      ipcMain.handle(channel, (event, ...args) => {
        if (!isTrusted(event)) {
          console.warn(`[ipc] refused ${channel}: not called from the cockpit page`);
          throw new Error(`${channel} refused: not called from the cockpit page`);
        }
        return listener(event, ...args);
      }),
  };
}
