import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { KbService } from '../services/KbService';
import { OkfCli } from '../services/OkfCli';
import type { KbScope, KbScopeStatsResult } from '../../shared/types/kb';

let kbService: KbService | null = null;

async function getKbService(configService: ConfigService): Promise<KbService> {
  if (!kbService) {
    kbService = new KbService(configService.getKnowledgeBasePath(), configService.getAdditionalKnowledgeRoots());
    await kbService.scan();
  }
  return kbService;
}

export interface KbIpcDeps {
  /** The checker runner for a workspace root (SPEC-0064); replaced in tests. */
  createOkfCli?: (workspaceRoot: string) => OkfCli;
}

export function registerKbIpc(ipcMain: TrustedIpc, configService: ConfigService, deps: KbIpcDeps = {}): void {
  kbService = null;
  const okfCli = () =>
    (deps.createOkfCli ?? ((root: string) => new OkfCli(root, process.execPath, configService.getProject().config.knowledgeBase.checkScript)))(
      configService.getWorkspaceRoot(),
    );

  ipcMain.handle('kb:getCategories', async () => {
    const svc = await getKbService(configService);
    return svc.getCategories();
  });

  // SPEC-0083: the folder tree split by knowledge base (main root, then additional roots).
  ipcMain.handle('kb:getBases', async () => {
    const svc = await getKbService(configService);
    return svc.getBases();
  });

  ipcMain.handle('kb:getDocuments', async (_event, category: string) => {
    const svc = await getKbService(configService);
    return svc.getDocuments(category);
  });

  ipcMain.handle('kb:getTypeGroups', async () => {
    const svc = await getKbService(configService);
    return svc.getTypeGroups();
  });

  ipcMain.handle('kb:getDocument', async (_event, path: string) => {
    const svc = await getKbService(configService);
    return svc.getDocument(path);
  });

  ipcMain.handle('kb:search', async (_event, query: string) => {
    const svc = await getKbService(configService);
    return svc.search(query);
  });

  // SPEC-0064: the knowledge base checker's report, and its index fix.
  ipcMain.handle('kb:health', async () => {
    const report = await okfCli().report(configService.getKnowledgeBasePath());
    // The checker reads the disk fresh; rescan so every finding's document can be opened.
    if (kbService) await kbService.scan();
    return report;
  });

  // DC-0001: document counts of one knowledge base or folder, for the health panel's scope.
  ipcMain.handle('kb:getScopeStats', async (_event, scope: unknown): Promise<KbScopeStatsResult> => {
    const s = scope as Partial<Record<keyof KbScope, unknown>> | null;
    const nonEmpty = (v: unknown) => typeof v === 'string' && v.length > 0;
    if (typeof s !== 'object' || s === null || !nonEmpty(s.base) || (s.folder !== undefined && !nonEmpty(s.folder))) {
      return { ok: false, message: 'Invalid scope' };
    }
    const valid = { base: s.base as string, ...(s.folder !== undefined ? { folder: s.folder as string } : {}) };
    try {
      const stats = (await getKbService(configService)).getScopeStats(valid);
      return stats
        ? { ok: true, stats }
        : { ok: false, message: `Unknown knowledge base or folder: ${valid.base}${valid.folder ? `/${valid.folder}` : ''}` };
    } catch (e) {
      console.warn('[kb] scope statistics failed:', e);
      return { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
  });

  ipcMain.handle('kb:fixIndexes', async (_event, apply: unknown) => {
    const result = await okfCli().fixIndexes(configService.getKnowledgeBasePath(), apply === true);
    if (result.applied) {
      // Created or extended index files must show in the explorer.
      const svc = await getKbService(configService);
      await svc.scan();
    }
    return result;
  });
}

/** Reads the knowledge base from disk again; nothing to do before its first use, which scans. */
export async function rescanKbIpc(): Promise<void> {
  await kbService?.scan();
}

/** Drops the cached service, so the next call builds it on the current workspace (DC-0002). */
export function resetKbIpc(): void {
  kbService = null;
}
