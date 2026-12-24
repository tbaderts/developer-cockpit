import * as cp from 'child_process';
import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { CiService, type CiExecFile } from '../services/ci/CiService';
import { GitHubActionsProvider, type FetchLike } from '../services/ci/GitHubActionsProvider';
import type { CiResult, CiTokenSetResult, CiTokenStatus } from '../../shared/types/ci';

/** The part of `CiTokenStore` the IPC uses. */
export interface CiTokens {
  isAvailable(): boolean;
  has(): boolean;
  get(): string | undefined;
  set(token: string): CiTokenSetResult;
  clear(): CiTokenSetResult;
}

export interface CiIpcDeps {
  configService: ConfigService;
  tokens: CiTokens;
  /** Test seam: a ready service. Production omits it. */
  service?: CiService;
  /** Test seams for the default service. */
  fetch?: FetchLike;
  execFile?: CiExecFile;
}

const INVALID: CiResult<never> = { ok: false, code: 'invalid', message: 'Invalid arguments.' };
const UNAVAILABLE: CiResult<never> = { ok: false, code: 'unavailable', message: 'The CI provider could not be asked. See the log for details.' };
/**
 * Any git branch name (also +, @, #, non-ASCII): 1–255 characters, no control characters, never
 * option-like. The value only reaches the provider as a URL query parameter (URLSearchParams).
 */
const BRANCH = /^(?!-)[^\u0000-\u001f\u007f]{1,255}$/; // eslint-disable-line no-control-regex

const isId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

let current: CiService | null = null;

/**
 * IPC for the read-only Builds view (DC-0003): runs, a run's jobs and graph, a job's log tail, and
 * the write-only provider token. Every channel resolves (never rejects); the token never leaves the
 * main process.
 */
export function registerCiIpc(ipcMain: TrustedIpc, deps: CiIpcDeps): void {
  const service =
    deps.service ??
    new CiService({
      provider: new GitHubActionsProvider(deps.fetch ?? ((url, init) => fetch(url, init))),
      execFile: (deps.execFile ?? cp.execFile) as CiExecFile,
      tokens: deps.tokens,
      workspaceRoot: () => deps.configService.getConfig().general.workspaceRoot,
    });
  current = service;

  const safe = async <T>(what: string, call: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await call();
    } catch (err) {
      console.warn(`[ci] ${what} failed (${err instanceof Error ? err.name : 'error'})`);
      return fallback;
    }
  };

  ipcMain.handle('ci:status', () => safe('status', () => service.status(), UNAVAILABLE));

  ipcMain.handle('ci:runs', (_e, branch?: unknown) => {
    if (branch !== undefined && !(typeof branch === 'string' && BRANCH.test(branch))) return INVALID;
    return safe('runs', () => service.runs(branch as string | undefined), UNAVAILABLE);
  });

  ipcMain.handle('ci:run', (_e, runId: unknown) => (isId(runId) ? safe('run', () => service.run(runId), UNAVAILABLE) : INVALID));

  ipcMain.handle('ci:jobLog', (_e, jobId: unknown) => (isId(jobId) ? safe('jobLog', () => service.jobLog(jobId), UNAVAILABLE) : INVALID));

  ipcMain.handle('ci:token:status', async (): Promise<CiTokenStatus> => {
    const saved = safeSync(() => deps.tokens.has(), false);
    const source = await safe('token status', () => service.authSource(), 'none' as const);
    return { saved, source, encryptionAvailable: safeSync(() => deps.tokens.isAvailable(), false) };
  });

  ipcMain.handle('ci:token:set', (_e, token: unknown): CiTokenSetResult => {
    if (typeof token !== 'string') return { ok: false, code: 'invalid', message: 'Invalid arguments.' };
    return safeSync(() => deps.tokens.set(token), { ok: false, code: 'storage-failed', message: 'The token could not be saved.' });
  });

  ipcMain.handle('ci:token:clear', (): CiTokenSetResult =>
    safeSync(() => deps.tokens.clear(), { ok: false, code: 'storage-failed', message: 'The token could not be removed.' }),
  );
}

/** Forget the cached repository on a workspace switch (DC-0002). */
export function resetCiIpc(): void {
  current?.reset();
}

function safeSync<T>(call: () => T, fallback: T): T {
  try {
    return call();
  } catch {
    return fallback;
  }
}
