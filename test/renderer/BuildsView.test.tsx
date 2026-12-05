// @vitest-environment jsdom
// The read-only Builds view (DC-0003): runs, filter, job graph, steps, failed-job log, polling and
// error states.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BuildsView } from '../../src/renderer/views/builds/BuildsView';
import { useCiStore } from '../../src/renderer/stores/ci';
import type { CiJob, CiResult, CiRun, CiRunDetail } from '../../src/shared/types/ci';

vi.mock('../../src/renderer/components/MermaidDiagram', () => ({
  MermaidDiagram: ({ source }: { source: string }) => <pre data-testid="mermaid">{source}</pre>,
  renderMermaidSvg: async () => '<svg/>',
}));

const run = (o: Partial<CiRun> & { id: number }): CiRun => ({
  workflow: 'CI',
  title: `Commit ${o.id}`,
  branch: 'main',
  sha: `${o.id}`.padEnd(40, 'f'),
  event: 'push',
  state: 'success',
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  durationMs: 125_000,
  url: `https://github.com/acme/widgets/actions/runs/${o.id}`,
  ...o,
});

const job = (o: Partial<CiJob> & { id: number; name: string }): CiJob => ({ state: 'success', startedAt: null, durationMs: 60_000, steps: [], url: '', ...o });

const RUNS = [run({ id: 2, branch: 'feat/x', title: 'Add CI view', workflow: 'Build', state: 'failure' }), run({ id: 1 })];

function detailOf(r: CiRun, jobs: CiJob[], edges: Array<[number, number]> = []): CiRunDetail {
  const finished = jobs.filter((j) => j.state !== 'queued' && j.state !== 'in_progress').length;
  return { run: r, jobs, edges, graphSource: 'workflow', finished, total: jobs.length };
}

const DETAIL = detailOf(
  RUNS[0],
  [
    job({
      id: 10,
      name: 'lint',
      steps: [
        { number: 1, name: 'Checkout', state: 'success', durationMs: 2_000 },
        { number: 2, name: 'Run lint', state: 'success', durationMs: 40_000 },
      ],
    }),
    job({ id: 11, name: 'test', state: 'failure', steps: [{ number: 1, name: 'npm test', state: 'failure', durationMs: 90_000 }] }),
    job({ id: 12, name: 'deploy', state: 'skipped', durationMs: null }),
  ],
  [[10, 12], [11, 12]],
);

type Api = {
  status: ReturnType<typeof vi.fn>;
  runs: ReturnType<typeof vi.fn>;
  run: ReturnType<typeof vi.fn>;
  jobLog: ReturnType<typeof vi.fn>;
};

function setup(opts: { runs?: (branch?: string) => Promise<CiResult<CiRun[]>>; run?: (id: number) => Promise<CiResult<CiRunDetail>>; status?: CiResult<unknown> } = {}) {
  const ci: Api = {
    status: vi.fn(async () => opts.status ?? { ok: true, data: { provider: 'github', repo: 'acme/widgets', auth: 'gh' } }),
    runs: vi.fn(opts.runs ?? (async () => ({ ok: true, data: RUNS }))),
    run: vi.fn(opts.run ?? (async () => ({ ok: true, data: DETAIL }))),
    jobLog: vi.fn(async (id: number) => ({ ok: true, data: `error in job ${id}\nexit 1` })),
  };
  const git = { getStatus: vi.fn(async () => ({ branch: 'feat/x' })) };
  const shell = { openExternal: vi.fn(async () => undefined) };
  (window as unknown as { cockpit: Record<string, unknown> }).cockpit = { ci, git, shell };
  const view = render(<BuildsView />);
  return { ci, view };
}

const rowOf = (text: string) => screen.getByText(text).closest('tr')!;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useCiStore.setState(useCiStore.getInitialState(), true);
});

describe('BuildsView (DC-0003)', () => {
  it('AC-1: lists runs with workflow, branch, short sha, state and duration', async () => {
    const { ci } = setup();
    expect(await screen.findByText('Add CI view')).toBeTruthy();
    expect(screen.getByTestId('ci-repo').textContent).toContain('acme/widgets');
    const cells = [...rowOf('Add CI view').querySelectorAll('td')].map((td) => td.textContent);
    expect(cells.slice(0, 7)).toEqual(['failed', 'Build', 'Add CI view', 'feat/x', '2fffffff'.slice(0, 7), 'push', '2m 5s']);
    // newest first, as the provider returned them
    const titles = screen.getAllByTestId('ci-run-title').map((e) => e.textContent);
    expect(titles).toEqual(['Add CI view', 'Commit 1']);
    expect(ci.runs).toHaveBeenCalledWith(undefined);
  });

  it('AC-1: current-branch filter asks for the checked-out branch', async () => {
    const { ci } = setup();
    await screen.findByText('Add CI view');
    fireEvent.click(within(screen.getByRole('group', { name: 'Branch filter' })).getByRole('button', { name: 'Current branch' }));
    await waitFor(() => expect(ci.runs).toHaveBeenLastCalledWith('feat/x'));
    fireEvent.click(within(screen.getByRole('group', { name: 'Branch filter' })).getByRole('button', { name: 'All branches' }));
    await waitFor(() => expect(ci.runs).toHaveBeenLastCalledWith(undefined));
  });

  it('AC-2: selecting a run shows the job graph and n of m jobs finished', async () => {
    const { ci } = setup();
    fireEvent.click(await screen.findByText('Add CI view'));
    expect(await screen.findByText('3 of 3 jobs finished')).toBeTruthy();
    expect(ci.run).toHaveBeenCalledWith(2);
    const src = screen.getByTestId('mermaid').textContent!;
    expect(src).toContain('j10["lint"]:::success');
    expect(src).toContain('j11["test"]:::failure');
    expect(src).toContain('j10 --> j12');
    expect(src).toContain('j11 --> j12');
  });

  it('AC-3: expanding a job lists its steps', async () => {
    const { ci } = setup();
    fireEvent.click(await screen.findByText('Add CI view'));
    fireEvent.click(await screen.findByRole('button', { name: /lint/ }));
    const steps = await screen.findByTestId('ci-steps-10');
    expect([...steps.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['passedCheckout2s', 'passedRun lint40s']);
    expect(ci.jobLog).not.toHaveBeenCalled();
  });

  it('AC-3: a failed job shows its log tail', async () => {
    const { ci } = setup();
    fireEvent.click(await screen.findByText('Add CI view'));
    fireEvent.click(await screen.findByRole('button', { name: /test/ }));
    expect((await screen.findByTestId('ci-log')).textContent).toBe('error in job 11\nexit 1');
    expect(ci.jobLog).toHaveBeenCalledWith(11);
  });

  it('AC-4: polls every 10 s while a run is active', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const active = [run({ id: 3, state: 'in_progress', title: 'Running one' })];
    const { ci } = setup({ runs: async () => ({ ok: true, data: active }) });
    await screen.findByText('Running one');
    const before = ci.runs.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(ci.runs.mock.calls.length).toBe(before + 1));
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(ci.runs.mock.calls.length).toBe(before + 2));
  });

  it('AC-4: polls every 60 s without a token, to stay within the unauthenticated rate limit', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const ci = {
      status: vi.fn(async () => ({ ok: true, data: { provider: 'github', repo: 'acme/widgets', auth: 'none' } })),
      runs: vi.fn(async () => ({ ok: true, data: [run({ id: 3, state: 'in_progress', title: 'Public run' })] })),
      run: vi.fn(),
      jobLog: vi.fn(),
    };
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = { ci, git: { getStatus: vi.fn(async () => ({ branch: 'main' })) }, shell: {} };
    render(<BuildsView />);
    await screen.findByText('Public run');
    const before = ci.runs.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(50_000);
    });
    expect(ci.runs.mock.calls.length).toBe(before);
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(ci.runs.mock.calls.length).toBe(before + 1));
  });

  it('AC-4: stops polling when all runs completed', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let state: CiRun['state'] = 'in_progress';
    const { ci } = setup({ runs: async () => ({ ok: true, data: [run({ id: 3, state, title: 'Finishing' })] }) });
    await screen.findByText('Finishing');
    state = 'success';
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(within(rowOf('Finishing')).getByText('passed')).toBeTruthy());
    const settled = ci.runs.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(ci.runs.mock.calls.length).toBe(settled);
  });

  it('AC-4: no requests after unmount', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { ci, view } = setup({ runs: async () => ({ ok: true, data: [run({ id: 3, state: 'queued', title: 'Waiting' })] }) });
    await screen.findByText('Waiting');
    const before = ci.runs.mock.calls.length;
    view.unmount();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(ci.runs.mock.calls.length).toBe(before);
  });

  it('AC-4: ticks never overlap', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let release: (() => void) | null = null;
    let n = 0;
    const { ci } = setup({
      runs: () => {
        n++;
        const data = { ok: true, data: [run({ id: 3, state: 'in_progress', title: 'Slow' })] };
        if (n !== 2) return Promise.resolve(data); // only the second call hangs
        return new Promise((resolve) => {
          release = () => resolve(data);
        });
      },
    });
    await screen.findByText('Slow');
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(ci.runs.mock.calls.length).toBe(2); // the hanging tick blocks the next ones
    await act(async () => {
      release!();
    });
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(ci.runs.mock.calls.length).toBe(3));
  });

  it('AC-7: shows a message per error code', async () => {
    const cases: Array<[string, string]> = [
      ['no_repo', "This workspace's origin is not a GitHub repository."],
      ['auth', 'GitHub rejected the request. Check the token in Settings → CI.'],
      ['rate_limited', 'GitHub API rate limit reached; it resets at 10:00:00. A token raises the limit.'],
      ['unavailable', 'GitHub could not be reached.'],
      ['not_found', 'Not found on GitHub, or no access. A token may be needed for private repositories.'],
    ];
    for (const [code, message] of cases) {
      const failing = { ok: false, code, message } as CiResult<never>;
      if (code === 'no_repo') setup({ status: failing });
      else setup({ runs: async () => failing });
      expect((await screen.findByTestId('ci-error')).textContent).toContain(message);
      cleanup();
      useCiStore.setState(useCiStore.getInitialState(), true);
    }
  });

  it('AC-7: keeps the last runs on a failed refresh', async () => {
    let fail = false;
    setup({ runs: async () => (fail ? { ok: false, code: 'unavailable', message: 'GitHub could not be reached.' } : { ok: true, data: RUNS }) });
    await screen.findByText('Add CI view');
    fail = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByTestId('ci-connection-lost')).toBeTruthy();
    expect(screen.getByText('Add CI view')).toBeTruthy();
  });

  it('AC-7: shows no runs yet', async () => {
    setup({ runs: async () => ({ ok: true, data: [] }) });
    expect(await screen.findByText('No workflow runs yet.')).toBeTruthy();
  });
});

describe('BuildsView review fixes (DC-0003)', () => {
  const cockpit = () => (window as unknown as { cockpit: { git: { getStatus: ReturnType<typeof vi.fn> } } }).cockpit;

  it('checkout: the current-branch filter follows a checkout between visits (AC-1)', async () => {
    const { ci, view } = setup();
    await screen.findByText('Add CI view');
    view.unmount();
    cockpit().git.getStatus.mockResolvedValue({ branch: 'main' });
    render(<BuildsView />);
    await waitFor(() => expect(cockpit().git.getStatus).toHaveBeenCalledTimes(2));
    fireEvent.click(within(await screen.findByRole('group', { name: 'Branch filter' })).getByRole('button', { name: 'Current branch' }));
    await waitFor(() => expect(ci.runs).toHaveBeenLastCalledWith('main'));
  });

  it('auth label follows a token change between visits', async () => {
    const { ci, view } = setup();
    await screen.findByText('Add CI view');
    expect(screen.getByTestId('ci-repo').textContent).toContain('gh CLI token');
    view.unmount();
    ci.status.mockResolvedValue({ ok: true, data: { provider: 'github', repo: 'acme/widgets', auth: 'token' } });
    render(<BuildsView />);
    await waitFor(() => expect(screen.getByTestId('ci-repo').textContent).toContain('saved token'));
  });

  it('banner: an auth failure after data shows its reason, not "connection lost" (AC-7)', async () => {
    let fail = false;
    setup({ runs: async () => (fail ? { ok: false, code: 'auth', message: 'GitHub rejected the request. Check the token in Settings → CI.' } : { ok: true, data: RUNS }) });
    await screen.findByText('Add CI view');
    fail = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    const banner = await screen.findByTestId('ci-refresh-error');
    expect(banner.textContent).toContain('GitHub rejected the request');
    expect(banner.textContent).not.toContain('Connection lost');
    expect(screen.queryByTestId('ci-connection-lost')).toBeNull();
  });

  it('banner: a failed filter change shows no runs of the other filter (AC-7)', async () => {
    setup({ runs: async (branch?: string) => (branch ? { ok: false, code: 'unavailable', message: 'GitHub could not be reached.' } : { ok: true, data: RUNS }) });
    await screen.findByText('Add CI view');
    fireEvent.click(within(screen.getByRole('group', { name: 'Branch filter' })).getByRole('button', { name: 'Current branch' }));
    expect((await screen.findByTestId('ci-error')).textContent).toContain('GitHub could not be reached.');
    expect(screen.queryByText('Add CI view')).toBeNull();
  });

  it('selected run: its jobs are fetched again on a tick and the header updates (AC-4)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let second = false;
    const r = run({ id: 2, state: 'in_progress', title: 'Live run' });
    const jobsNow = () => [job({ id: 1, name: 'a' }), job({ id: 2, name: 'b', state: second ? 'success' : 'in_progress' })];
    const { ci } = setup({
      runs: async () => ({ ok: true, data: [{ ...r, state: 'success' as const }] }),
      run: async () => ({ ok: true, data: detailOf({ ...r, state: second ? 'success' : 'in_progress' }, jobsNow()) }),
    });
    fireEvent.click(await screen.findByText('Live run'));
    expect(await screen.findByText('1 of 2 jobs finished')).toBeTruthy();
    second = true;
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(await screen.findByText('2 of 2 jobs finished')).toBeTruthy();
    expect(ci.run).toHaveBeenCalledTimes(2);
  });

  it('overlap: selecting a run while a tick hangs waits for it (AC-4)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let release: (() => void) | null = null;
    let n = 0;
    const active = [run({ id: 5, state: 'in_progress', title: 'Hanging' })];
    const { ci } = setup({
      runs: () => {
        n++;
        if (n !== 2) return Promise.resolve({ ok: true, data: active }); // only the second call hangs
        return new Promise((resolve) => {
          release = () => resolve({ ok: true, data: active });
        });
      },
    });
    await screen.findByText('Hanging');
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    fireEvent.click(screen.getByText('Hanging'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(ci.run).not.toHaveBeenCalled();
    await act(async () => {
      release!();
    });
    await waitFor(() => expect(ci.run).toHaveBeenCalledWith(5));
  });

  it('rate limit: a rate-limited detail answer pauses polling (AC-4, AC-7)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { ci } = setup({
      runs: async () => ({ ok: true, data: [run({ id: 6, state: 'in_progress', title: 'Limited' })] }),
      run: async () => ({ ok: false, code: 'rate_limited', message: 'GitHub API rate limit reached; it resets at 10:00:00. A token raises the limit.' }),
    });
    fireEvent.click(await screen.findByText('Limited'));
    expect(await screen.findByText(/rate limit reached/)).toBeTruthy();
    const before = ci.runs.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(ci.runs.mock.calls.length).toBe(before);
  });
});

describe('BuildsView re-review fix (DC-0003)', () => {
  it('rate limit: a poll whose run detail is rate-limited stays paused even if the runs answer comes later (AC-4)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let tick = false;
    const active = [run({ id: 7, state: 'in_progress', title: 'Race' })];
    const { ci } = setup({
      // on the tick, the runs answer arrives after the detail answer
      runs: () => (tick ? new Promise((resolve) => setTimeout(() => resolve({ ok: true, data: active }), 20)) : Promise.resolve({ ok: true, data: active })),
      run: async () =>
        tick
          ? { ok: false, code: 'rate_limited', message: 'GitHub API rate limit reached; it resets at 10:00:00. A token raises the limit.' }
          : { ok: true, data: detailOf(active[0], [job({ id: 1, name: 'a', state: 'in_progress' })]) },
    });
    fireEvent.click(await screen.findByText('Race'));
    await screen.findByText('0 of 1 jobs finished');
    tick = true;
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await waitFor(() => expect(useCiStore.getState().busy).toBe(false));
    await waitFor(() => expect(ci.run).toHaveBeenCalledTimes(2));
    const before = ci.runs.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(ci.runs.mock.calls.length).toBe(before);
  });
});
