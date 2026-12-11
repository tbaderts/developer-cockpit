// workspaces:list and workspaces:select — switching the cockpit to another repository (SPEC-0086).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { registerWorkspacesIpc } from '../../src/main/ipc/workspaces.ipc';
import { ConfigService } from '../../src/main/services/ConfigService';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function fakeIpcMain() {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const ipcMain = { handle: (channel: string, fn: (...args: unknown[]) => unknown) => handlers.set(channel, fn) };
  const invoke = async (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args);
  return { ipcMain: ipcMain as unknown as IpcMain, invoke };
}

async function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-wsipc-'));
  dirs.push(tmp);
  const parent = path.join(tmp, 'workspace');
  const shop = path.join(parent, 'shop');
  const cockpit = path.join(parent, 'developer-cockpit');
  for (const d of [shop, cockpit]) {
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'cockpit.yaml'), `project:\n  name: ${path.basename(d)}\n`);
  }
  // the shop project file sets a knowledge base root that must not leak into the personal settings
  fs.writeFileSync(path.join(shop, 'cockpit.yaml'), 'project:\n  name: Shop\nknowledgeBase:\n  root: shop-knowledge-base\n');
  const configDir = path.join(tmp, 'config');
  fs.mkdirSync(configDir);
  fs.writeFileSync(path.join(configDir, 'config.json'), JSON.stringify({ ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, workspaceRoot: shop } }));
  const configService = new ConfigService(configDir);
  await configService.load();
  const execFile = vi.fn((_c: string, _a: string[], _o: unknown, cb: (e: Error | null, out: string, err: string) => void) => cb(new Error('no origin'), '', ''));
  const switched = vi.fn(async () => {});
  const { ipcMain, invoke } = fakeIpcMain();
  registerWorkspacesIpc(ipcMain, { configService, execFile, switched });
  const saved = () => JSON.parse(fs.readFileSync(path.join(configDir, 'config.json'), 'utf8'));
  return { shop, cockpit, parent, invoke, switched, saved };
}

describe('workspaces.ipc (SPEC-0086)', () => {
  it('lists the current workspace and its siblings', async () => {
    const { invoke } = await setup();
    const list = (await invoke('workspaces:list')) as { name: string; current: boolean }[];
    expect(list.map((w) => [w.name, w.current])).toEqual([['Shop', true], ['developer-cockpit', false]]);
  });

  it('select saves the workspace and switches without relaunching (DC-0002)', async () => {
    const { cockpit, shop, invoke, switched, saved } = await setup();
    // AC-1: the only way on is the in-process switch; the deps have no relaunch any more
    expect(await invoke('workspaces:select', cockpit)).toEqual({ ok: true });
    expect(switched).toHaveBeenCalledOnce();
    const file = saved();
    expect(file.general.workspaceRoot).toBe(cockpit);
    expect(file.general.workspaces).toEqual([cockpit]);
    // only the workspace fields change: no project-file values are written into the personal settings
    expect(file.knowledgeBase.rootPath).toBe(DEFAULT_CONFIG.knowledgeBase.rootPath);

    // switching back puts it first, without duplicates
    expect(await invoke('workspaces:select', shop)).toEqual({ ok: true });
    expect(saved().general.workspaces).toEqual([shop, cockpit]);
  });

  it('select refuses a path that is not listed (SPEC-0086 AC-6)', async () => {
    const { parent, invoke, switched, saved } = await setup();
    const before = saved();
    for (const bad of [path.join(parent, 'elsewhere'), 'C:/Windows', 42, '']) {
      const r = (await invoke('workspaces:select', bad)) as { ok: boolean; code: string };
      expect(r.ok).toBe(false);
    }
    expect(switched).not.toHaveBeenCalled();
    expect(saved()).toEqual(before);
  });

  it('a failed save is reported, not thrown, and does not switch (review)', async () => {
    const { cockpit, invoke, switched } = await setup();
    const spy = vi.spyOn(ConfigService.prototype, 'saveWorkspace').mockRejectedValueOnce(new Error('EACCES: permission denied'));
    expect(await invoke('workspaces:select', cockpit)).toEqual({ ok: false, code: 'save_failed', message: 'Could not save the workspace: EACCES: permission denied' });
    expect(switched).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('refuses to switch while COCKPIT_WORKSPACE_ROOT pins the workspace (review)', async () => {
    const { cockpit, shop, invoke, switched, saved } = await setup();
    const before = saved();
    vi.stubEnv('COCKPIT_WORKSPACE_ROOT', shop);
    try {
      const r = (await invoke('workspaces:select', cockpit)) as { ok: boolean; code: string; message: string };
      expect(r).toMatchObject({ ok: false, code: 'pinned' });
      expect(r.message).toMatch(/COCKPIT_WORKSPACE_ROOT/);
      expect(switched).not.toHaveBeenCalled();
      expect(saved()).toEqual(before);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('select refuses a saved workspace whose folder is gone (SPEC-0086 AC-7)', async () => {
    const { cockpit, shop, invoke, switched } = await setup();
    // both become saved workspaces; the cockpit is current
    await invoke('workspaces:select', cockpit);
    await invoke('workspaces:select', shop);
    await invoke('workspaces:select', cockpit);
    switched.mockClear();
    const gone = shop;
    fs.rmSync(gone, { recursive: true, force: true });
    expect(await invoke('workspaces:select', gone)).toMatchObject({ ok: false, code: 'unavailable' });
    expect(switched).not.toHaveBeenCalled();
  });

  it('selecting the current workspace does nothing (DC-0002)', async () => {
    const { shop, invoke, switched, saved } = await setup();
    const before = saved();
    // AC-6
    expect(await invoke('workspaces:select', shop)).toEqual({ ok: true });
    expect(switched).not.toHaveBeenCalled();
    expect(saved()).toEqual(before);
  });

  it('a failing switch is logged and still resolves ok (DC-0002)', async () => {
    const { cockpit, invoke, switched, saved } = await setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      switched.mockRejectedValueOnce(new Error('window gone'));
      // AC-8: the choice is saved, so the call still succeeds
      expect(await invoke('workspaces:select', cockpit)).toEqual({ ok: true });
      expect(saved().general.workspaceRoot).toBe(cockpit);
      expect(warn).toHaveBeenCalledWith('[workspaces] the switch did not complete: window gone');
    } finally {
      warn.mockRestore();
    }
  });

  it('after a switch the list marks the new workspace current (DC-0002)', async () => {
    const { cockpit, invoke } = await setup();
    await invoke('workspaces:select', cockpit);
    // AC-4: the reloaded status bar asks again and sees the new workspace
    const list = (await invoke('workspaces:list')) as { path: string; current: boolean }[];
    expect(list.find((w) => w.current)?.path).toBe(cockpit);
  });
});
