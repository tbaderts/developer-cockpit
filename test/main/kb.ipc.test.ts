// kb.ipc.test.ts - kb:health and kb:fixIndexes run the checker on the configured knowledge base,
// and an applied fix refreshes the explorer (SPEC-0064, AC-7 and AC-8).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { registerKbIpc } from '../../src/main/ipc/kb.ipc';
import type { ConfigService } from '../../src/main/services/ConfigService';
import type { OkfCli } from '../../src/main/services/OkfCli';

function fakeIpcMain() {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const ipcMain = { handle: (channel: string, fn: (...args: unknown[]) => unknown) => handlers.set(channel, fn) };
  const invoke = async (channel: string, ...args: unknown[]) => {
    const h = handlers.get(channel);
    if (!h) throw new Error(`no handler for ${channel}`);
    return h({}, ...args);
  };
  return { ipcMain: ipcMain as unknown as IpcMain, invoke };
}

const doc = (title: string) => `---\ntitle: ${title}\n---\n# ${title}\n`;

describe('kb.ipc health tools (SPEC-0064)', () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

  function setup() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-ipc-'));
    dirs.push(root);
    const kbPath = path.join(root, 'kb');
    fs.mkdirSync(path.join(kbPath, 'domain'), { recursive: true });
    fs.writeFileSync(path.join(kbPath, 'domain', 'order.md'), doc('Order'));
    const configService = {
      getWorkspaceRoot: () => root,
      getKnowledgeBasePath: () => kbPath,
      getAdditionalKnowledgeRoots: () => [],
    } as unknown as ConfigService;
    const report = { concepts: 1, errors: [], warnings: [], stats: { documents: 1 } };
    const cli = {
      report: vi.fn(async () => report),
      fixIndexes: vi.fn(async (_kb: string, apply: boolean) => {
        // Stands in for the CLI writing an index: the explorer must see the new file afterwards.
        if (apply) fs.writeFileSync(path.join(kbPath, 'domain', 'index.md'), doc('Domain'));
        return { applied: apply, changes: [] };
      }),
    };
    const createCli = vi.fn(() => cli as unknown as OkfCli);
    const { ipcMain, invoke } = fakeIpcMain();
    registerKbIpc(ipcMain, configService, { createOkfCli: createCli });
    return { root, kbPath, cli, createCli, invoke, report };
  }

  it('kb:health runs the checker of the configured workspace on the configured knowledge base', async () => {
    const { root, kbPath, cli, createCli, invoke, report } = setup();
    expect(await invoke('kb:health')).toEqual(report);
    expect(createCli).toHaveBeenCalledWith(root);
    expect(cli.report).toHaveBeenCalledWith(kbPath);
  });

  it('kb:fixIndexes previews without rescanning, and applies with a rescan', async () => {
    const { kbPath, cli, invoke } = setup();
    expect(await invoke('kb:getCategories')).toEqual([expect.objectContaining({ id: 'domain', documentCount: 1 })]);

    expect(await invoke('kb:fixIndexes', false)).toEqual({ applied: false, changes: [] });
    expect(cli.fixIndexes).toHaveBeenLastCalledWith(kbPath, false);

    expect(await invoke('kb:fixIndexes', true)).toEqual({ applied: true, changes: [] });
    expect(cli.fixIndexes).toHaveBeenLastCalledWith(kbPath, true);
    // The rescan picked up the written index.md.
    expect(await invoke('kb:getDocument', 'domain/index.md')).toEqual(expect.objectContaining({ title: 'Domain' }));
  });

  it('kb:health rescans the explorer, so a document created since the last scan opens (review)', async () => {
    const { kbPath, invoke } = setup();
    await invoke('kb:getCategories');
    fs.writeFileSync(path.join(kbPath, 'domain', 'fill.md'), doc('Fill'));
    await invoke('kb:health');
    expect(await invoke('kb:getDocument', 'domain/fill.md')).toEqual(expect.objectContaining({ title: 'Fill' }));
  });

  it('kb:fixIndexes treats anything but true as a dry run', async () => {
    const { kbPath, cli, invoke } = setup();
    await invoke('kb:fixIndexes', 'yes');
    expect(cli.fixIndexes).toHaveBeenLastCalledWith(kbPath, false);
  });
});

describe('kb.ipc knowledge bases (SPEC-0083)', () => {
  it('kb:getBases returns the grouped tree (SPEC-0083)', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-ipc-bases-'));
    try {
      const kbPath = path.join(root, 'shop-knowledge-base');
      fs.mkdirSync(path.join(kbPath, 'domain'), { recursive: true });
      fs.writeFileSync(path.join(kbPath, 'domain', 'order.md'), doc('Order'));
      const wikiPath = path.join(root, 'openwiki');
      fs.mkdirSync(path.join(wikiPath, 'shop-api'), { recursive: true });
      fs.writeFileSync(path.join(wikiPath, 'shop-api', 'notifications.md'), doc('Notifications'));
      const configService = {
        getWorkspaceRoot: () => root,
        getKnowledgeBasePath: () => kbPath,
        getAdditionalKnowledgeRoots: () => [
          { name: 'openwiki', path: wikiPath },
          { name: 'later', path: path.join(root, 'later') },
        ],
      } as unknown as ConfigService;
      const { ipcMain, invoke } = fakeIpcMain();
      registerKbIpc(ipcMain, configService);

      expect(await invoke('kb:getBases')).toEqual([
        { name: 'shop-knowledge-base', available: true, documentCount: 1, categories: [expect.objectContaining({ id: 'domain' })] },
        { name: 'openwiki', available: true, documentCount: 1, categories: [expect.objectContaining({ id: 'openwiki/shop-api' })] },
        { name: 'later', available: false, documentCount: 0, categories: [] },
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('kb.ipc type view', () => {
  it('kb:getTypeGroups groups the configured knowledge base by OKF type', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-ipc-types-'));
    try {
      const kbPath = path.join(root, 'kb');
      fs.mkdirSync(path.join(kbPath, 'domain'), { recursive: true });
      fs.writeFileSync(path.join(kbPath, 'domain', 'order.md'), '---\ntype: Domain Concept\ntitle: Order\n---\n# Order\n');
      const configService = { getWorkspaceRoot: () => root, getKnowledgeBasePath: () => kbPath, getAdditionalKnowledgeRoots: () => [] } as unknown as ConfigService;
      const { ipcMain, invoke } = fakeIpcMain();
      registerKbIpc(ipcMain, configService);

      expect(await invoke('kb:getTypeGroups')).toEqual([
        { type: 'Domain Concept', count: 1, subgroups: [{ label: 'Domain Concept', documents: [expect.objectContaining({ label: 'Order', relativePath: 'domain/order.md' })] }] },
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('kb.ipc scope statistics (DC-0001)', () => {
  it('kb:getScopeStats returns the counts, and ok false for an unknown or invalid scope', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-ipc-scope-'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const kbPath = path.join(root, 'kb');
      fs.mkdirSync(path.join(kbPath, 'domain'), { recursive: true });
      fs.writeFileSync(path.join(kbPath, 'domain', 'order.md'), '---\ntype: Domain Concept\nstatus: draft\ntitle: Order\n---\n# Order\n');
      const configService = { getWorkspaceRoot: () => root, getKnowledgeBasePath: () => kbPath, getAdditionalKnowledgeRoots: () => [] } as unknown as ConfigService;
      const { ipcMain, invoke } = fakeIpcMain();
      registerKbIpc(ipcMain, configService);

      expect(await invoke('kb:getScopeStats', { base: 'kb', folder: 'domain' })).toEqual({
        ok: true,
        stats: { documents: 1, byType: { 'Domain Concept': 1 }, byStatus: { draft: 1 }, byFolder: { root: 1 } },
      });
      expect(await invoke('kb:getScopeStats', { base: 'kb', folder: 'nope' })).toEqual({
        ok: false,
        message: 'Unknown knowledge base or folder: kb/nope',
      });
      for (const bad of [undefined, 'kb', { base: '' }, { base: 'kb', folder: 3 }, { base: 'kb', folder: '' }]) {
        expect(await invoke('kb:getScopeStats', bad)).toEqual({ ok: false, message: 'Invalid scope' });
      }
    } finally {
      warn.mockRestore();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('kb.ipc scope statistics errors (DC-0001 review)', () => {
  it('kb:getScopeStats logs and returns ok false when scanning fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const configService = {
        getWorkspaceRoot: () => os.tmpdir(),
        getKnowledgeBasePath: () => { throw new Error('no knowledge base configured'); },
        getAdditionalKnowledgeRoots: () => [],
      } as unknown as ConfigService;
      const { ipcMain, invoke } = fakeIpcMain();
      registerKbIpc(ipcMain, configService);

      expect(await invoke('kb:getScopeStats', { base: 'kb' })).toEqual({ ok: false, message: 'no knowledge base configured' });
      expect(warn).toHaveBeenCalledWith('[kb] scope statistics failed:', expect.any(Error));
    } finally {
      warn.mockRestore();
    }
  });
});
