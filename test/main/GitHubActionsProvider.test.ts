import { describe, expect, it, vi } from 'vitest';
import { GitHubActionsProvider, toState, type FetchLike } from '../../src/main/services/ci/GitHubActionsProvider';

const REPO = 'acme/widgets';
const API = 'https://api.github.com';

type Route = { status?: number; body?: unknown; text?: string; headers?: Record<string, string> } | ((init: RequestInit) => Response | Promise<Response>);

/** A fake fetch answering by exact URL; records every call. */
function fakeFetch(routes: Record<string, Route>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetch: FetchLike = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const route = routes[url];
    if (!route) return new Response('{"message":"Not Found"}', { status: 404 });
    if (typeof route === 'function') return route(init);
    const body = route.text ?? JSON.stringify(route.body ?? {});
    return new Response(route.status === 304 ? null : body, { status: route.status ?? 200, headers: route.headers });
  });
  return { fetch, calls };
}

function apiRun(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'CI',
    display_title: 'Add feature',
    head_branch: 'main',
    head_sha: 'a'.repeat(40),
    event: 'push',
    status: 'completed',
    conclusion: 'success',
    created_at: '2026-12-01T10:00:00Z',
    run_started_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:05:00Z',
    html_url: 'https://github.com/acme/widgets/actions/runs/1',
    path: '.github/workflows/ci.yml',
    ...over,
  };
}

function apiJob(id: number, name: string, over: Record<string, unknown> = {}) {
  return {
    id,
    name,
    status: 'completed',
    conclusion: 'success',
    started_at: '2026-12-01T10:00:00Z',
    completed_at: '2026-12-01T10:01:00Z',
    html_url: `https://github.com/acme/widgets/actions/runs/1/job/${id}`,
    steps: [],
    ...over,
  };
}

const WORKFLOW = `
name: CI
on: push
jobs:
  lint:
    runs-on: ubuntu-latest
    steps: [{ run: echo }]
  test:
    name: Unit tests
    runs-on: ubuntu-latest
    strategy: { matrix: { node: [20, 22] } }
    steps: [{ run: echo }]
  build:
    needs: [lint, test]
    runs-on: ubuntu-latest
    steps: [{ run: echo }]
  deploy:
    needs: build
    uses: ./.github/workflows/deploy.yml
`;

const b64 = (s: string) => Buffer.from(s, 'utf-8').toString('base64');

describe('toState', () => {
  it('normalises status and conclusion', () => {
    expect(toState('completed', 'success')).toBe('success');
    expect(toState('completed', 'neutral')).toBe('success');
    expect(toState('completed', 'failure')).toBe('failure');
    expect(toState('completed', 'timed_out')).toBe('failure');
    expect(toState('completed', 'startup_failure')).toBe('failure');
    expect(toState('completed', 'cancelled')).toBe('cancelled');
    expect(toState('completed', 'skipped')).toBe('skipped');
    expect(toState('in_progress', null)).toBe('in_progress');
    expect(toState('queued', null)).toBe('queued');
    expect(toState('waiting', null)).toBe('queued');
  });
});

describe('GitHubActionsProvider runs (AC-1)', () => {
  it('runs maps and sorts runs newest first', async () => {
    const { fetch, calls } = fakeFetch({
      [`${API}/repos/${REPO}/actions/runs?per_page=50`]: {
        body: {
          workflow_runs: [
            apiRun({ id: 1, created_at: '2026-12-01T10:00:00Z' }),
            apiRun({ id: 2, created_at: '2026-12-02T10:00:00Z', status: 'in_progress', conclusion: null, head_branch: 'feat/x' }),
          ],
        },
      },
    });
    const res = await new GitHubActionsProvider(fetch).runs(REPO, undefined, undefined);
    expect(res.ok).toBe(true);
    expect(res.data!.map((r) => r.id)).toEqual([2, 1]);
    expect(res.data![1]).toEqual({
      id: 1,
      workflow: 'CI',
      title: 'Add feature',
      branch: 'main',
      sha: 'a'.repeat(40),
      event: 'push',
      state: 'success',
      createdAt: '2026-12-01T10:00:00Z',
      durationMs: 5 * 60_000,
      url: 'https://github.com/acme/widgets/actions/runs/1',
    });
    expect(res.data![0].state).toBe('in_progress');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Accept).toBe('application/vnd.github+json');
    expect(headers.Authorization).toBeUndefined();
  });

  it('runs passes the branch filter and the token', async () => {
    const { fetch, calls } = fakeFetch({
      [`${API}/repos/${REPO}/actions/runs?per_page=50&branch=feat%2Fx`]: { body: { workflow_runs: [] } },
    });
    const res = await new GitHubActionsProvider(fetch).runs(REPO, 'feat/x', 'tok123');
    expect(res).toEqual({ ok: true, data: [] });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok123');
  });
});

describe('GitHubActionsProvider run detail (AC-2, AC-3)', () => {
  const runUrl = `${API}/repos/${REPO}/actions/runs/1`;
  const jobsUrl = `${API}/repos/${REPO}/actions/runs/1/jobs?per_page=100`;
  const wfUrl = `${API}/repos/${REPO}/contents/.github/workflows/ci.yml?ref=${'a'.repeat(40)}`;
  const jobs = [
    apiJob(10, 'lint'),
    apiJob(11, 'Unit tests (20)'),
    apiJob(12, 'Unit tests (22)', { status: 'in_progress', conclusion: null, completed_at: null }),
    apiJob(13, 'build', { status: 'queued', conclusion: null, started_at: null, completed_at: null }),
    apiJob(14, 'deploy / release', { status: 'queued', conclusion: null, started_at: null, completed_at: null }),
  ];

  it('run builds edges from workflow needs', async () => {
    const { fetch } = fakeFetch({
      [runUrl]: { body: apiRun({ status: 'in_progress', conclusion: null }) },
      [jobsUrl]: { body: { jobs } },
      [wfUrl]: { body: { content: b64(WORKFLOW), encoding: 'base64' } },
    });
    const res = await new GitHubActionsProvider(fetch).run(REPO, 1, undefined);
    expect(res.ok).toBe(true);
    expect(res.data!.graphSource).toBe('workflow');
    expect(res.data!.edges).toEqual(expect.arrayContaining([[10, 13], [11, 13], [12, 13], [13, 14]]));
    expect(res.data!.edges).toHaveLength(4);
  });

  it('run maps matrix and reusable job names', async () => {
    const { fetch } = fakeFetch({
      [runUrl]: { body: apiRun() },
      [jobsUrl]: { body: { jobs } },
      [wfUrl]: { body: { content: b64(WORKFLOW), encoding: 'base64' } },
    });
    const res = await new GitHubActionsProvider(fetch).run(REPO, 1, undefined);
    // matrix "Unit tests (20)/(22)" map to job key `test`; "deploy / release" maps to `deploy`
    expect(res.data!.edges).toContainEqual([11, 13]);
    expect(res.data!.edges).toContainEqual([13, 14]);
  });

  it('run without a readable workflow has no edges', async () => {
    const { fetch } = fakeFetch({
      [runUrl]: { body: apiRun() },
      [jobsUrl]: { body: { jobs } },
      [wfUrl]: { body: { content: b64('jobs: [unclosed'), encoding: 'base64' } },
    });
    const res = await new GitHubActionsProvider(fetch).run(REPO, 1, undefined);
    expect(res.ok).toBe(true);
    expect(res.data!.graphSource).toBe('none');
    expect(res.data!.edges).toEqual([]);
    expect(res.data!.jobs).toHaveLength(5);

    const missing = fakeFetch({ [runUrl]: { body: apiRun() }, [jobsUrl]: { body: { jobs } } });
    const res2 = await new GitHubActionsProvider(missing.fetch).run(REPO, 1, undefined);
    expect(res2.ok).toBe(true);
    expect(res2.data!.graphSource).toBe('none');
  });

  it('run reads the workflow file of a commit only once', async () => {
    const { fetch, calls } = fakeFetch({
      [runUrl]: { body: apiRun() },
      [jobsUrl]: { body: { jobs } },
      [wfUrl]: { body: { content: b64(WORKFLOW), encoding: 'base64' } },
    });
    const provider = new GitHubActionsProvider(fetch);
    await provider.run(REPO, 1, undefined);
    const second = await provider.run(REPO, 1, undefined);
    expect(calls.filter((c) => c.url === wfUrl)).toHaveLength(1);
    expect(second.data!.edges).toHaveLength(4);
  });

  it('run counts finished jobs', async () => {
    const { fetch } = fakeFetch({
      [runUrl]: { body: apiRun() },
      [jobsUrl]: { body: { jobs } },
      [wfUrl]: { body: { content: b64(WORKFLOW), encoding: 'base64' } },
    });
    const res = await new GitHubActionsProvider(fetch).run(REPO, 1, undefined);
    expect(res.data!.finished).toBe(2);
    expect(res.data!.total).toBe(5);
  });

  it('steps ordered with state and duration', async () => {
    const withSteps = [
      apiJob(10, 'lint', {
        steps: [
          { number: 2, name: 'Run lint', status: 'completed', conclusion: 'failure', started_at: '2026-12-01T10:00:10Z', completed_at: '2026-12-01T10:00:40Z' },
          { number: 1, name: 'Checkout', status: 'completed', conclusion: 'success', started_at: '2026-12-01T10:00:00Z', completed_at: '2026-12-01T10:00:10Z' },
          { number: 3, name: 'Post', status: 'queued', conclusion: null, started_at: null, completed_at: null },
        ],
      }),
    ];
    const { fetch } = fakeFetch({ [runUrl]: { body: apiRun() }, [jobsUrl]: { body: { jobs: withSteps } } });
    const res = await new GitHubActionsProvider(fetch).run(REPO, 1, undefined);
    const job = res.data!.jobs[0];
    expect(job.durationMs).toBe(60_000);
    expect(job.steps).toEqual([
      { number: 1, name: 'Checkout', state: 'success', durationMs: 10_000 },
      { number: 2, name: 'Run lint', state: 'failure', durationMs: 30_000 },
      { number: 3, name: 'Post', state: 'queued', durationMs: null },
    ]);
  });
});

describe('GitHubActionsProvider job log, errors and ETags (AC-3, AC-4, AC-7)', () => {
  it('jobLog returns the last 200 lines', async () => {
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i + 1}`);
    const { fetch } = fakeFetch({ [`${API}/repos/${REPO}/actions/jobs/77/logs`]: { text: lines.join('\r\n') + '\r\n' } });
    const res = await new GitHubActionsProvider(fetch).jobLog(REPO, 77, 'tok');
    expect(res.ok).toBe(true);
    const out = res.data!.split('\n');
    expect(out).toHaveLength(200);
    expect(out[0]).toBe('line 51');
    expect(out[199]).toBe('line 250');
    expect(res.data).not.toContain('\r');
  });

  it('maps 401, 403 rate limit, 403, 404, network error and bad JSON to codes', async () => {
    const url = `${API}/repos/${REPO}/actions/runs?per_page=50`;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const MESSAGES: Record<string, RegExp> = {
      auth: /^GitHub rejected the request\. Check the token in Settings → CI\.$/,
      rate_limited: /^GitHub API rate limit reached; it resets at .+\. A token raises the limit\.$/,
      not_found: /^Not found on GitHub, or no access\. A token may be needed for private repositories\.$/,
      unavailable: /^(GitHub could not be reached\.|GitHub answered 500\.)$/,
      parse_error: /^GitHub sent a response that could not be read\.$/,
    };
    const cases: Array<[Route | 'throw', string]> = [
      [{ status: 401, body: { message: 'Bad credentials' } }, 'auth'],
      [{ status: 403, body: { message: 'rate' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764930000' } }, 'rate_limited'],
      [{ status: 429, body: {}, headers: { 'x-ratelimit-remaining': '0' } }, 'rate_limited'],
      [{ status: 403, body: { message: 'Forbidden' } }, 'auth'],
      [{ status: 404, body: { message: 'Not Found' } }, 'not_found'],
      [{ status: 500, body: {} }, 'unavailable'],
      ['throw', 'unavailable'],
      [{ text: 'not json' }, 'parse_error'],
    ];
    for (const [route, code] of cases) {
      const fetch: FetchLike =
        route === 'throw' ? vi.fn(async () => { throw new TypeError('fetch failed'); }) : fakeFetch({ [url]: route }).fetch;
      const res = await new GitHubActionsProvider(fetch).runs(REPO, undefined, 'secret-token-xyz');
      expect(res.ok, code).toBe(false);
      expect(res.code, JSON.stringify(route)).toBe(code);
      expect(res.message).toMatch(MESSAGES[code]); // each code has its own specific message (AC-7)
      expect(res.message).not.toContain('secret-token-xyz');
    }
    expect(warn.mock.calls.flat().join('\n')).not.toContain('secret-token-xyz');
    expect(warn.mock.calls.every((c) => String(c[0]).startsWith('[ci]'))).toBe(true);
    warn.mockRestore();
  });

  it('sends If-None-Match and reuses the body on 304', async () => {
    const url = `${API}/repos/${REPO}/actions/runs?per_page=50`;
    let n = 0;
    const { fetch, calls } = fakeFetch({
      [url]: (init) => {
        n++;
        const etag = (init.headers as Record<string, string>)['If-None-Match'];
        if (n === 1) return new Response(JSON.stringify({ workflow_runs: [apiRun()] }), { status: 200, headers: { etag: 'W/"abc"' } });
        expect(etag).toBe('W/"abc"');
        return new Response(null, { status: 304 });
      },
    });
    const provider = new GitHubActionsProvider(fetch);
    const first = await provider.runs(REPO, undefined, undefined);
    const second = await provider.runs(REPO, undefined, undefined);
    expect(calls).toHaveLength(2);
    expect(second).toEqual(first);
    expect(second.data).toHaveLength(1);
  });
});
