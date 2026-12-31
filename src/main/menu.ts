import { Menu, shell, app, BrowserWindow, dialog, nativeImage } from 'electron';
import type { ProjectLink } from '../shared/projectConfig';
import { openExternalSafely } from './security/navigation';
import { windowIconPath } from './windowIcon';

/** The project's links from cockpit.yaml as Help menu items, after a separator; none when empty. */
export function helpLinkItems(links: ProjectLink[], open: (url: string) => unknown = (url) => openExternalSafely(url, (safe) => shell.openExternal(safe))): Electron.MenuItemConstructorOptions[] {
  if (!links.length) return [];
  return [{ type: 'separator' }, ...links.map((l) => ({ label: l.label, click: () => void open(l.url) }))];
}

export function createApplicationMenu(links: ProjectLink[] = []): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            win?.webContents.send('navigate', 'settings');
          },
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Go',
      submenu: [
        {
          label: 'Command Palette',
          accelerator: 'CmdOrCtrl+K',
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            win?.webContents.send('toggle-command-palette');
          },
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Developer Cockpit',
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) {
              const icon = nativeImage.createFromPath(windowIconPath(process.env.DEV_SERVER === 'true', __dirname));
              dialog.showMessageBox(win, {
                type: 'info',
                icon: icon.resize({ width: 64, height: 64 }),
                title: 'Developer Cockpit',
                message: `Developer Cockpit v${app.getVersion()}`,
                detail: 'Unified workbench for spec-driven development.',
              });
            }
          },
        },
        ...helpLinkItems(links),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
