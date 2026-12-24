import * as cp from 'child_process';
import * as path from 'path';
import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { WorkspacesService } from '../services/WorkspacesService';
import type { WorkspaceEntry, WorkspaceSelectResult } from '../../shared/types/workspaces';

export interface WorkspacesIpcDeps {
  configService: ConfigService;
  /** Test seam: a fake execFile for `git remote get-url origin`. */
  execFile?: unknown;
  /** Rebinds the main process to the saved workspace and reloads the page (DC-0002). */
  switched: () => Promise<void>;
}

const same = (a: string, b: string) => {
  const norm = (p: string) => path.resolve(p).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b);
};

/**
 * The workspace selector (SPEC-0086): which repositories the cockpit can switch to, and switching.
 * Switching saves the choice, then moves the running app to it (DC-0002): the file watcher, the
 * knowledge base, spec tickets and storyboards bind to the workspace root, so `switched` rebinds
 * them and reloads the page. The app keeps running, so a dev session (npm run dev) survives.
 */
export function registerWorkspacesIpc(ipcMain: TrustedIpc, deps: WorkspacesIpcDeps): void {
  const service = new WorkspacesService((deps.execFile ?? cp.execFile) as never);
  const list = (): Promise<WorkspaceEntry[]> => {
    const general = deps.configService.getConfig().general;
    return service.list(general.workspaceRoot, general.workspaces ?? []);
  };

  ipcMain.handle('workspaces:list', () => list());

  ipcMain.handle('workspaces:select', async (_e, target: unknown): Promise<WorkspaceSelectResult> => {
    if (typeof target !== 'string' || !target.trim()) return { ok: false, code: 'invalid', message: 'A workspace path is required.' };
    // The environment variable wins over the saved root, so a switch would not take effect.
    if (process.env.COCKPIT_WORKSPACE_ROOT) {
      return { ok: false, code: 'pinned', message: 'The workspace is set by COCKPIT_WORKSPACE_ROOT; start the cockpit without it to switch.' };
    }
    const entry = (await list()).find((w) => same(w.path, target));
    if (!entry) return { ok: false, code: 'invalid', message: 'Not one of the listed workspaces.' };
    if (!entry.available) return { ok: false, code: 'unavailable', message: `${entry.path} no longer exists.` };
    if (same(entry.path, deps.configService.getWorkspaceRoot())) return { ok: true };
    const saved = deps.configService.getConfig().general.workspaces ?? [];
    try {
      await deps.configService.saveWorkspace(entry.path, [entry.path, ...saved.filter((p) => !same(p, entry.path))]);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`[workspaces] could not save the workspace: ${reason}`);
      return { ok: false, code: 'save_failed', message: `Could not save the workspace: ${reason}` };
    }
    try {
      await deps.switched();
    } catch (err) {
      // The choice is saved; the page shows whatever rebinding managed, and a restart completes it.
      console.warn(`[workspaces] the switch did not complete: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { ok: true };
  });
}
