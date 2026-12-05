import { parse as parseYaml } from 'yaml';
import type { CiJob, CiResult, CiRun, CiRunDetail, CiState, CiStep } from '../../../shared/types/ci';
import type { CiProvider } from './CiProvider';

/** The part of `fetch` the provider uses (injected for tests). */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.github.com';
const TIMEOUT_MS = 10_000;
const RUNS_PER_PAGE = 50;
export const LOG_LINES = 200;
const MAX_CACHE = 200;

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Failure = { ok: false; code: NonNullable<CiResult<never>['code']>; message: string };
/** Internal results: a failure narrows to `Failure`, which fits any `CiResult<T>`. */
type Outcome<T> = { ok: true; data: T } | Failure;

/** GitHub's status + conclusion as one UI state. */
export function toState(status: unknown, conclusion: unknown): CiState {
  if (status === 'completed') {
    switch (conclusion) {
      case 'success':
      case 'neutral':
        return 'success';
      case 'cancelled':
      case 'stale':
        return 'cancelled';
      case 'skipped':
        return 'skipped';
      default:
        return 'failure'; // failure, timed_out, action_required, startup_failure
    }
  }
  return status === 'in_progress' ? 'in_progress' : 'queued';
}

function duration(start: unknown, end: unknown): number | null {
  const s = typeof start === 'string' ? Date.parse(start) : NaN;
  if (Number.isNaN(s)) return null;
  const e = typeof end === 'string' ? Date.parse(end) : Date.now();
  return Number.isNaN(e) ? null : Math.max(0, e - s);
}

function toRun(r: Raw): CiRun {
  const state = toState(r.status, r.conclusion);
  return {
    id: Number(r.id),
    workflow: String(r.name ?? ''),
    title: String(r.display_title ?? ''),
    branch: String(r.head_branch ?? ''),
    sha: String(r.head_sha ?? ''),
    event: String(r.event ?? ''),
    state,
    createdAt: String(r.created_at ?? ''),
    durationMs: duration(r.run_started_at ?? r.created_at, state === 'queued' || state === 'in_progress' ? undefined : r.updated_at),
    url: String(r.html_url ?? ''),
  };
}

function toStep(s: Raw): CiStep {
  return { number: Number(s.number), name: String(s.name ?? ''), state: toState(s.status, s.conclusion), durationMs: duration(s.started_at, s.completed_at ?? undefined) };
}

function toJob(j: Raw): CiJob {
  const steps = ((j.steps ?? []) as Raw[]).map(toStep).sort((a, b) => a.number - b.number);
  return {
    id: Number(j.id),
    name: String(j.name ?? ''),
    state: toState(j.status, j.conclusion),
    startedAt: typeof j.started_at === 'string' ? j.started_at : null,
    durationMs: duration(j.started_at, j.completed_at ?? undefined),
    steps,
    url: String(j.html_url ?? ''),
  };
}

/**
 * Edges from the workflow file's `jobs.<key>.needs`. API job names are the YAML `name:` (or the
 * key), with " (<matrix values>)" for matrix jobs and " / <called job>" for reusable workflows.
 */
export function needsEdges(workflow: unknown, jobs: CiJob[]): Array<[number, number]> {
  const defs = (workflow as Raw | null)?.jobs;
  if (!defs || typeof defs !== 'object' || Array.isArray(defs)) return [];
  const idsFor = (key: string): number[] => {
    const def = defs[key] as Raw | undefined;
    const display = typeof def?.name === 'string' && !def.name.includes('${{') ? def.name : key;
    return jobs.filter((j) => j.name === display || j.name.startsWith(`${display} (`) || j.name.startsWith(`${display} / `)).map((j) => j.id);
  };
  const edges: Array<[number, number]> = [];
  for (const key of Object.keys(defs)) {
    const needs = (defs[key] as Raw | undefined)?.needs;
    const list = typeof needs === 'string' ? [needs] : Array.isArray(needs) ? needs.filter((n): n is string => typeof n === 'string') : [];
    const to = idsFor(key);
    for (const need of list) for (const from of idsFor(need)) for (const t of to) edges.push([from, t]);
  }
  return edges;
}

/**
 * Read-only GitHub Actions access over the REST API (DC-0003). Conditional requests: a 304 reuses
 * the cached body (not counted against the rate limit). Never throws; the token is never logged.
 */
export class GitHubActionsProvider implements CiProvider {
  readonly id = 'github' as const;
  private readonly cache = new Map<string, { etag: string; body: string }>();
  /** Parsed workflow files by repo, commit and path; null = missing or unparsable. */
  private readonly workflows = new Map<string, unknown>();

  constructor(private readonly fetch: FetchLike) {}

  async runs(repo: string, branch: string | undefined, token: string | undefined): Promise<CiResult<CiRun[]>> {
    const q = new URLSearchParams({ per_page: String(RUNS_PER_PAGE) });
    if (branch) q.set('branch', branch);
    const res = await this.json(`${API}/repos/${repo}/actions/runs?${q}`, token);
    if (!res.ok) return res;
    const runs = ((res.data?.workflow_runs ?? []) as Raw[]).map(toRun);
    runs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
    return { ok: true, data: runs };
  }

  async run(repo: string, runId: number, token: string | undefined): Promise<CiResult<CiRunDetail>> {
    const [runRes, jobsRes] = await Promise.all([
      this.json(`${API}/repos/${repo}/actions/runs/${runId}`, token),
      this.json(`${API}/repos/${repo}/actions/runs/${runId}/jobs?per_page=100`, token),
    ]);
    if (!runRes.ok) return runRes;
    if (!jobsRes.ok) return jobsRes;
    const raw = runRes.data as Raw;
    const run = toRun(raw);
    const jobs = ((jobsRes.data?.jobs ?? []) as Raw[]).map(toJob);
    const workflow = await this.workflow(repo, raw.path, run.sha, token);
    const edges = workflow === undefined ? [] : needsEdges(workflow, jobs);
    const finished = jobs.filter((j) => j.state !== 'queued' && j.state !== 'in_progress').length;
    return { ok: true, data: { run, jobs, edges, graphSource: workflow === undefined ? 'none' : 'workflow', finished, total: jobs.length } };
  }

  async jobLog(repo: string, jobId: number, token: string | undefined): Promise<CiResult<string>> {
    const res = await this.request(`${API}/repos/${repo}/actions/jobs/${jobId}/logs`, token, false);
    if (!res.ok) return res;
    const lines = (res.data ?? '').split(/\r?\n/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return { ok: true, data: lines.slice(-LOG_LINES).join('\n') };
  }

  /**
   * The parsed workflow file at the run's commit, or undefined when it cannot be read or parsed.
   * A file at a commit never changes, so the answer (also "missing" or "unparsable") is remembered
   * and polling a run does not fetch it again; only network or auth failures are retried.
   */
  private async workflow(repo: string, filePath: unknown, sha: string, token: string | undefined): Promise<unknown> {
    if (typeof filePath !== 'string' || !filePath || !sha) return undefined;
    const key = `${repo}@${sha}:${filePath}`;
    if (this.workflows.has(key)) return this.workflows.get(key) ?? undefined;
    const encoded = filePath.split('/').map(encodeURIComponent).join('/');
    const res = await this.json(`${API}/repos/${repo}/contents/${encoded}?${new URLSearchParams({ ref: sha })}`, token);
    if (!res.ok && res.code !== 'not_found') return undefined;
    let parsed: unknown = null;
    if (res.ok && typeof res.data?.content === 'string') {
      try {
        const doc: unknown = parseYaml(Buffer.from(res.data.content, 'base64').toString('utf-8'));
        parsed = doc && typeof doc === 'object' ? doc : null;
      } catch {
        console.warn(`[ci] the workflow file ${filePath} could not be parsed; the job graph has no edges`);
      }
    }
    this.workflows.set(key, parsed);
    if (this.workflows.size > MAX_CACHE) this.workflows.delete(this.workflows.keys().next().value as string);
    return parsed ?? undefined;
  }

  private async json(url: string, token: string | undefined): Promise<Outcome<Raw>> {
    const res = await this.request(url, token, true);
    if (!res.ok) return res;
    try {
      return { ok: true, data: JSON.parse(res.data ?? '') as Raw };
    } catch {
      console.warn(`[ci] unexpected response from ${redact(url)}`);
      return { ok: false, code: 'parse_error', message: 'GitHub sent a response that could not be read.' };
    }
  }

  /** GET with the API headers; the body text, or a typed failure. */
  private async request(url: string, token: string | undefined, cacheable: boolean): Promise<Outcome<string>> {
    const key = `${token ? 'auth' : 'anon'} ${url}`;
    const cached = cacheable ? this.cache.get(key) : undefined;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'developer-cockpit',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (cached) headers['If-None-Match'] = cached.etag;
    let res: Response;
    try {
      res = await this.fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      console.warn(`[ci] GitHub could not be reached (${err instanceof Error ? err.name : 'error'}) for ${redact(url)}`);
      return { ok: false, code: 'unavailable', message: 'GitHub could not be reached.' };
    }
    if (res.status === 304 && cached) return { ok: true, data: cached.body };
    if (!res.ok) return failure(res, url);
    let body: string;
    try {
      body = await res.text();
    } catch {
      return { ok: false, code: 'unavailable', message: 'GitHub could not be reached.' };
    }
    const etag = res.headers.get('etag');
    if (cacheable && etag) {
      this.cache.delete(key);
      this.cache.set(key, { etag, body });
      if (this.cache.size > MAX_CACHE) this.cache.delete(this.cache.keys().next().value as string);
    }
    return { ok: true, data: body };
  }
}

function failure(res: Response, url: string): Failure {
  const where = redact(url);
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    const at = Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000).toLocaleTimeString() : 'later';
    console.warn(`[ci] GitHub API rate limit reached (${where})`);
    return { ok: false, code: 'rate_limited', message: `GitHub API rate limit reached; it resets at ${at}. A token raises the limit.` };
  }
  if (res.status === 401 || res.status === 403) {
    console.warn(`[ci] GitHub refused the request (${res.status}) for ${where}`);
    return { ok: false, code: 'auth', message: 'GitHub rejected the request. Check the token in Settings → CI.' };
  }
  if (res.status === 404) {
    console.warn(`[ci] not found (404): ${where}`);
    return { ok: false, code: 'not_found', message: 'Not found on GitHub, or no access. A token may be needed for private repositories.' };
  }
  console.warn(`[ci] GitHub answered ${res.status} for ${where}`);
  return { ok: false, code: 'unavailable', message: `GitHub answered ${res.status}.` };
}

/** The URL without its query string, for log lines. */
function redact(url: string): string {
  return url.split('?')[0];
}
