// Only the cockpit's own page may call the API (DC-0014).
import * as fs from 'fs';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { isOwnPageCall, trustedIpc } from '../../src/main/security/trustedIpc';
import { COCKPIT_ROOT } from '../fixtures/workspace';

const PAGE = 'file:///opt/cockpit/index.html';
const contents = { id: 1 };
const own = { sender: contents, senderFrame: { url: `${PAGE}#kb`, parent: null } };

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
afterEach(() => { warn.mockRestore(); });

function setup(mainWindow: unknown) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const ipcMain = { handle: (c: string, fn: (...args: unknown[]) => unknown) => handlers.set(c, fn) } as unknown as IpcMain;
  const handler = vi.fn((_event: unknown, ...args: unknown[]) => ({ ok: true, args }));
  trustedIpc(ipcMain, (event) => isOwnPageCall(event, mainWindow as never, PAGE)).handle('fs:readFile', handler);
  return { handler, call: async (event: unknown, ...args: unknown[]) => handlers.get('fs:readFile')!(event, ...args) };
}

describe('trustedIpc', () => {
  it('answers the own page', async () => {
    const { handler, call } = setup(contents);
    await expect(call(own, 'a', 2)).resolves.toEqual({ ok: true, args: ['a', 2] });
    expect(handler).toHaveBeenCalledWith(own, 'a', 2);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['another page', { sender: contents, senderFrame: { url: 'https://example.test/', parent: null } }],
    ['another local file', { sender: contents, senderFrame: { url: 'file:///opt/cockpit/other.html', parent: null } }],
    ['a frame', { sender: contents, senderFrame: { url: PAGE, parent: {} } }],
    ['another window', { sender: { id: 2 }, senderFrame: { url: PAGE, parent: null } }],
    ['a missing frame', { sender: contents, senderFrame: null }],
  ])('refuses %s', async (_name, event) => {
    const { handler, call } = setup(contents);
    await expect(call(event, 'a')).rejects.toThrow('refused');
    expect(handler).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe('[ipc] refused fs:readFile: not called from the cockpit page');
  });

  it('refuses every call while there is no window', async () => {
    const { handler, call } = setup(undefined);
    await expect(call(own)).rejects.toThrow('refused');
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('src/main/index.ts', () => {
  const index = fs.readFileSync(path.join(COCKPIT_ROOT, 'src', 'main', 'index.ts'), 'utf8');

  it('registers every channel through the wrapper', () => {
    expect(index).toMatch(/const ipc = trustedIpc\(ipcMain, /);
    // The import and the wrapper are the only places that name Electron's own ipcMain.
    expect(index.match(/\bipcMain\b/g)).toHaveLength(2);
    const registrations = index.match(/\bregister\w+Ipc\(\w+/g) ?? [];
    expect(registrations.filter((r) => r !== 'registerAllIpc').length).toBeGreaterThan(10);
    expect(registrations.every((r) => r.endsWith('(ipc'))).toBe(true);
  });

  it('guards the window before the page loads', () => {
    expect(index.indexOf('guardWindow(mainWindow.webContents, PAGE_URL')).toBeGreaterThan(0);
    expect(index.indexOf('guardWindow(mainWindow.webContents')).toBeLessThan(index.indexOf('mainWindow.loadURL(PAGE_URL)'));
  });

  it('no other module of the main process uses ipcMain directly', () => {
    const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]);
    const offenders = files(path.join(COCKPIT_ROOT, 'src', 'main'))
      .filter((f) => /import\s+(?!type)\{[^}]*(?<!type )\bipcMain\b[^}]*\}\s+from 'electron'/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.basename(f));
    expect(offenders).toEqual(['index.ts']);
  });
});
