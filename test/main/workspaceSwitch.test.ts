// workspaceSwitch.test.ts - switching the running cockpit to another workspace (DC-0002): the switch
// steps, the assistant's knowledge base, and the IPC caches that bind to the workspace root.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { nextAssistantKb, runSwitchSteps, switchSteps } from '../../src/main/workspaceSwitch';
import { ConfigService } from '../../src/main/services/ConfigService';
import { KbService } from '../../src/main/services/KbService';
import { registerFsIpc, resetFsIpc } from '../../src/main/ipc/fs.ipc';
import { registerGitIpc, resetGitIpc } from '../../src/main/ipc/git.ipc';
import { registerKbIpc, resetKbIpc } from '../../src/main/ipc/kb.ipc';
import { registerRequirementsIpc, resetRequirementsIpc } from '../../src/main/ipc/requirements.ipc';
import { registerSpecTicketsIpc, resetSpecTicketsIpc } from '../../src/main/ipc/specTickets.ipc';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';
import { createWorkspace, ticketMeta, type Workspace } from '../fixtures/workspace';

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((c) => c()));

describe('runSwitchSteps (DC-0002)', () => {
  it('runs every step in order and reloads last', async () => {
    const order: string[] = [];
    await runSwitchSteps([
      { name: 'caches', run: () => { order.push('caches'); } },
      { name: 'watcher', run: async () => { order.push('watcher'); } },
      { name: 'reload', run: () => { order.push('reload'); } },
    ]);
    // AC-4: the page reloads once, after everything else is on the new workspace
    expect(order).toEqual(['caches', 'watcher', 'reload']);
  });

  it('a failing step is logged and the rest still run', async () => {
    const log = vi.fn();
    const order: string[] = [];
    await expect(runSwitchSteps([
      { name: 'watcher', run: () => { throw new Error('EPERM'); } },
      { name: 'assistant KB', run: () => Promise.reject(new Error('scan failed')) },
      { name: 'reload', run: () => { order.push('reload'); } },
    ], log)).resolves.toBeUndefined();
    // AC-8
    expect(log).toHaveBeenCalledWith('[workspaces] watcher failed after the switch: EPERM');
    expect(log).toHaveBeenCalledWith('[workspaces] assistant KB failed after the switch: scan failed');
    expect(order).toEqual(['reload']);
  });
});

describe('switchSteps (DC-0002)', () => {
  it('moves every part to the new workspace, then reloads the page once, last', async () => {
    const calls: string[] = [];
    const record = (name: string) => () => { calls.push(name); };
    const targets = {
      resetCaches: record('caches'),
      retargetWatcher: record('watcher'),
      reconfigureStoryboards: record('storyboards'),
      retargetAssistantKb: record('assistant KB'),
      setKbPrefix: record('KB prefix'),
      rebuildMenu: record('menu'),
      reload: record('reload'),
    };
    await runSwitchSteps(switchSteps(targets));
    // AC-2, AC-3, AC-5: every workspace-bound part is moved; AC-4: the reload comes once, after them
    expect(calls).toEqual(['caches', 'watcher', 'storyboards', 'assistant KB', 'KB prefix', 'menu', 'reload']);
  });
});

describe('nextAssistantKb (DC-0002)', () => {
  it('the assistant KB is rebuilt on the new workspace', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-switch-kb-'));
    cleanups.push(() => fs.rmSync(tmp, { recursive: true, force: true }));
    const kbA = path.join(tmp, 'a', 'kb');
    const kbB = path.join(tmp, 'b', 'kb');
    fs.mkdirSync(kbA, { recursive: true });
    fs.mkdirSync(kbB, { recursive: true });
    fs.writeFileSync(path.join(kbB, 'fill.md'), '---\ntitle: Partial Fill\n---\n# Partial Fill\n');

    const current = new KbService(kbA);
    // AC-5: a different knowledge base gives a new service that finds B's documents
    const next = nextAssistantKb(current, kbB, []);
    expect(next).not.toBeNull();
    await next!.scan();
    expect(next!.search('Partial Fill').map((r) => r.document.relativePath)).toEqual(['fill.md']);
    // the same knowledge base keeps the current one
    expect(nextAssistantKb(current, kbA, [])).toBeNull();
    expect(nextAssistantKb(null, kbA, [])).not.toBeNull();
  });
});

describe('workspace-bound IPC caches (DC-0002)', () => {
  function fakeIpcMain() {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const ipcMain = { handle: (channel: string, fn: (...args: unknown[]) => unknown) => handlers.set(channel, fn) };
    const invoke = async (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args);
    return { ipcMain: ipcMain as unknown as IpcMain, invoke };
  }

  function project(ws: Workspace, name: string, id: string) {
    fs.writeFileSync(path.join(ws.root, 'cockpit.yaml'), `project:\n  name: ${name}\nknowledgeBase:\n  root: shop-knowledge-base\n`);
    fs.mkdirSync(path.join(ws.root, 'shop-knowledge-base', 'capabilities'), { recursive: true });
    fs.writeFileSync(path.join(ws.root, 'shop-knowledge-base', 'capabilities', `${name}.md`), `---\ntitle: ${name} capability\n---\n# ${name}\n`);
    fs.writeFileSync(path.join(ws.root, `${name}.txt`), name);
    ws.writeTicket(`changes/${id}-thing`, ticketMeta(id, { title: `${name} ticket` }));
  }

  it('reset IPC caches answer from the new workspace', async () => {
    const a = createWorkspace();
    const b = createWorkspace();
    cleanups.push(() => a.cleanup(), () => b.cleanup());
    project(a, 'alpha', 'SPEC-0001');
    project(b, 'beta', 'SPEC-0002');
    b.git('checkout', '-q', '-b', 'feature-b');
    const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-switch-config-'));
    cleanups.push(() => fs.rmSync(configDir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(configDir, 'config.json'), JSON.stringify({ ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, workspaceRoot: a.root } }));
    const configService = new ConfigService(configDir);
    await configService.load();
    const { ipcMain, invoke } = fakeIpcMain();
    registerFsIpc(ipcMain, configService);
    registerGitIpc(ipcMain, configService);
    registerKbIpc(ipcMain, configService);
    registerRequirementsIpc(ipcMain, configService);
    registerSpecTicketsIpc(ipcMain, configService);

    const names = (entries: { name: string }[]) => entries.map((e) => e.name);
    const answers = async () => ({
      files: names(((await invoke('fs:readDir', '.')) as { value: { name: string }[] }).value),
      branch: ((await invoke('git:getStatus')) as { branch: string }).branch,
      capabilities: ((await invoke('requirements:getCapabilities')) as { title: string }[]).map((c) => c.title),
      kbDocs: ((await invoke('kb:search', 'capability')) as { document: { title: string } }[]).map((r) => r.document.title),
      tickets: ((await invoke('specTickets:list', false)) as { tickets: { id: string }[] }).tickets.map((t) => t.id),
    });
    // every service is built on A first
    const before = await answers();
    expect(before.files).toContain('alpha.txt');
    expect(before.branch).toBe('main');
    expect(before.capabilities).toEqual(['alpha capability']);
    expect(before.kbDocs).toEqual(['alpha capability']);
    expect(before.tickets).toEqual(['SPEC-0001']);

    // AC-2: after saving B and resetting the caches, every channel answers from B
    await configService.saveWorkspace(b.root, [b.root, a.root]);
    [resetFsIpc, resetGitIpc, resetKbIpc, resetRequirementsIpc, resetSpecTicketsIpc].forEach((reset) => reset());
    const after = await answers();
    expect(after.files).toContain('beta.txt');
    expect(after.files).not.toContain('alpha.txt');
    expect(after.branch).toBe('feature-b');
    expect(after.capabilities).toEqual(['beta capability']);
    expect(after.kbDocs).toEqual(['beta capability']);
    expect(after.tickets).toEqual(['SPEC-0002']);
  }, 30_000);
});
