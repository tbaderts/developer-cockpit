import { shell, app } from 'electron';
import type { TrustedIpc } from '../security/trustedIpc';
import { openExternalSafely } from '../security/navigation';

export function registerShellIpc(ipcMain: TrustedIpc): void {
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    await openExternalSafely(url, (safe) => shell.openExternal(safe));
  });

  ipcMain.handle('shell:showItemInFolder', async (_event, path: string) => {
    shell.showItemInFolder(path);
  });

  ipcMain.handle('shell:getAppVersion', async () => {
    return app.getVersion();
  });

  ipcMain.handle('shell:getPlatform', async () => {
    return process.platform;
  });
}
