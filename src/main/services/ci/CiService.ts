import { githubRepo } from '../WorkspacesService';
import type { CiAuthSource, CiResult, CiRun, CiRunDetail, CiStatus } from '../../../shared/types/ci';
import type { CiProvider } from './CiProvider';

export type CiExecFile = (
  cmd: string,
  args: string[],
  opts: Record<string, unknown>,
  cb: (err: Error | null, stdout: string, stderr: string) => void,
) => unknown;

export interface CiServiceDeps {
  provider: CiProvider;
  execFile: CiExecFile;
  /** The saved token (decrypted), or undefined. */
  tokens: { get(): string | undefined };
  /** The current workspace root (it changes on a workspace switch). */
  workspaceRoot: () => string;
  gitPath?: string;
  ghPath?: string;
}

const EXEC_TIMEOUT_MS = 5_000;
const GH_CACHE_MS = 5 * 60_000;
/** What `gh auth token` prints for a real token; anything else (a message) is ignored. */
const GH_TOKEN = /^[\w-]{20,255}$/;

type Failure = { ok: false; code: NonNullable<CiResult<never>['code']>; message: string };
const NO_REPO: Failure = { ok: false, code: 'no_repo', message: "This workspace's origin is not a GitHub repository." };
const UNAVAILABLE: Failure = { ok: false, code: 'unavailable', message: 'The CI provider could not be asked. See the log for details.' };

/**
 * The CI area's main-process service (DC-0003): finds the workspace's GitHub repository from its
 * `origin` remote, picks the token (saved → `gh auth token` → none) and asks the provider. Never
 * throws; the token never leaves the main process and is never logged.
 */
export class CiService {
  private repoCache: { root: string; repo: string } | null = null;
  private ghCache: { token: string | undefined; at: number } | null = null;

  constructor(private readonly deps: CiServiceDeps) {}

  /** Forget the cached repository and `gh` token (workspace switch). */
  reset(): void {
    this.repoCache = null;
    this.ghCache = null;
  }

  async status(): Promise<CiResult<CiStatus>> {
    return this.guard('status', async () => {
      const repo = await this.repo();
      if (!repo) return NO_REPO;
      const { source } = await this.token();
      return { ok: true, data: { provider: this.deps.provider.id, repo, auth: source } };
    });
  }

  runs(branch?: string): Promise<CiResult<CiRun[]>> {
    return this.withRepo('runs', (repo, token) => this.deps.provider.runs(repo, branch, token));
  }

  run(runId: number): Promise<CiResult<CiRunDetail>> {
    return this.withRepo('run', (repo, token) => this.deps.provider.run(repo, runId, token));
  }

  jobLog(jobId: number): Promise<CiResult<string>> {
    return this.withRepo('jobLog', (repo, token) => this.deps.provider.jobLog(repo, jobId, token));
  }

  /** Where the token comes from now (for Settings). */
  async authSource(): Promise<CiAuthSource> {
    try {
      return (await this.token()).source;
    } catch {
      return 'none';
    }
  }

  private withRepo<T>(what: string, call: (repo: string, token: string | undefined) => Promise<CiResult<T>>): Promise<CiResult<T>> {
    return this.guard(what, async () => {
      const repo = await this.repo();
      if (!repo) return NO_REPO;
      const { token } = await this.token();
      return call(repo, token);
    });
  }

  private async guard<T>(what: string, body: () => Promise<CiResult<T>>): Promise<CiResult<T>> {
    try {
      return await body();
    } catch (err) {
      // The message of an unexpected error is not logged: it could carry request details.
      console.warn(`[ci] ${what} failed unexpectedly (${err instanceof Error ? err.name : 'error'})`);
      return UNAVAILABLE;
    }
  }

  private async repo(): Promise<string> {
    const root = this.deps.workspaceRoot();
    if (this.repoCache?.root === root) return this.repoCache.repo;
    const url = await this.exec(this.deps.gitPath ?? 'git', ['-C', root, 'remote', 'get-url', 'origin']);
    const repo = url ? githubRepo(url) : '';
    this.repoCache = { root, repo };
    return repo;
  }

  private async token(): Promise<{ token: string | undefined; source: CiAuthSource }> {
    const saved = this.deps.tokens.get();
    if (saved) return { token: saved, source: 'token' };
    if (!this.ghCache || Date.now() - this.ghCache.at > GH_CACHE_MS) {
      const out = (await this.exec(this.deps.ghPath ?? 'gh', ['auth', 'token'])).trim();
      this.ghCache = { token: GH_TOKEN.test(out) ? out : undefined, at: Date.now() };
    }
    return this.ghCache.token ? { token: this.ghCache.token, source: 'gh' } : { token: undefined, source: 'none' };
  }

  /** stdout of a command without a shell, or '' when it fails (missing tool, no origin, not logged in). */
  private exec(cmd: string, args: string[]): Promise<string> {
    return new Promise((resolve) => {
      try {
        this.deps.execFile(cmd, args, { timeout: EXEC_TIMEOUT_MS, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout ?? '').trim()));
      } catch {
        resolve('');
      }
    });
  }
}
