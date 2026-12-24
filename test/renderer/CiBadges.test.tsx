// @vitest-environment jsdom
// CI badges on Branch Manager rows and Commit Log entries (DC-0003 AC-5).
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { BranchList } from '../../src/renderer/views/branch-manager/BranchList';
import { CommitLog } from '../../src/renderer/views/git-overview/CommitLog';
import { useCiStore } from '../../src/renderer/stores/ci';
import type { CiRun } from '../../src/shared/types/ci';
import type { GitBranch, GitLogEntry } from '../../src/shared/types/git';

const SHA_A = 'a1b2c3d'.padEnd(40, '0');
const SHA_B = 'b1b2c3d'.padEnd(40, '0');

const run = (o: Partial<CiRun> & { id: number }): CiRun => ({
  workflow: 'CI', title: '', branch: 'main', sha: SHA_A, event: 'push', state: 'success',
  createdAt: '2026-12-01T10:00:00Z', durationMs: 1000, url: '', ...o,
});

const RUNS = [
  run({ id: 1, branch: 'main', state: 'failure', createdAt: '2026-12-01T09:00:00Z', sha: SHA_B }),
  run({ id: 2, branch: 'main', state: 'success', createdAt: '2026-12-01T10:00:00Z', sha: SHA_A }),
  run({ id: 3, branch: 'feat/x', state: 'in_progress', createdAt: '2026-12-01T11:00:00Z', sha: 'c'.repeat(40) }),
];

const branch = (o: Partial<GitBranch> & { name: string }): GitBranch => ({
  current: false, remote: false, tracking: null, lastCommit: '', lastCommitDate: '', aheadDefault: 0, behindDefault: 0, merged: false, ...o,
});

const entry = (hash: string, message: string): GitLogEntry => ({ hash, author: 'dev', date: '2026-12-01T10:00:00Z', message, refs: '' });

afterEach(() => {
  cleanup();
  useCiStore.setState(useCiStore.getInitialState(), true);
});

describe('CI badges (DC-0003 AC-5)', () => {
  it('branch rows show the latest run state', () => {
    useCiStore.setState({ badgeRuns: RUNS });
    render(<BranchList branches={[branch({ name: 'main', current: true }), branch({ name: 'feat/x' })]} selectedBranch={null} onSelect={() => {}} />);
    expect(screen.getByText('main').closest('button')!.querySelector('[aria-label="CI: passed"]')).toBeTruthy();
    expect(screen.getByText('feat/x').closest('button')!.querySelector('[aria-label="CI: running"]')).toBeTruthy();
  });

  it('remote branch names match without the remote prefix', () => {
    useCiStore.setState({ badgeRuns: RUNS });
    render(<BranchList branches={[branch({ name: 'origin/feat/x', remote: true })]} selectedBranch={null} onSelect={() => {}} />);
    expect(screen.getByText('origin/feat/x').closest('button')!.querySelector('[aria-label="CI: running"]')).toBeTruthy();
  });

  it('commit rows show the run state for their sha', () => {
    useCiStore.setState({ badgeRuns: RUNS });
    render(<CommitLog log={[entry(SHA_A, 'good'), entry(SHA_B, 'bad'), entry('d'.repeat(40), 'no ci')]} selectedHash={null} onSelect={() => {}} />);
    expect(screen.getByText('good').closest('tr')!.querySelector('[aria-label="CI: passed"]')).toBeTruthy();
    expect(screen.getByText('bad').closest('tr')!.querySelector('[aria-label="CI: failed"]')).toBeTruthy();
  });

  it('rows without a run show no badge', () => {
    useCiStore.setState({ badgeRuns: RUNS });
    render(
      <>
        <BranchList branches={[branch({ name: 'chore/none' })]} selectedBranch={null} onSelect={() => {}} />
        <CommitLog log={[entry('d'.repeat(40), 'no ci')]} selectedHash={null} onSelect={() => {}} />
      </>,
    );
    expect(screen.queryAllByTestId('ci-badge')).toHaveLength(0);
  });

  it('loadBadges asks once for all branches, reuses the answer for 30 s, and stays empty on failure', async () => {
    const runs = vi.fn(async () => ({ ok: true, data: RUNS }));
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = { ci: { runs } };
    await useCiStore.getState().loadBadges();
    await useCiStore.getState().loadBadges();
    expect(runs).toHaveBeenCalledTimes(1);
    expect(runs).toHaveBeenCalledWith();
    expect(useCiStore.getState().badgeRuns).toHaveLength(3);

    runs.mockResolvedValueOnce({ ok: false, code: 'no_repo', message: 'x' } as never);
    await useCiStore.getState().loadBadges(true);
    expect(useCiStore.getState().badgeRuns).toEqual([]);
  });

  it('Branch Manager loads the badges when it opens', async () => {
    const runs = vi.fn(async () => ({ ok: true, data: RUNS }));
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
      ci: { runs },
      git: {
        getBranches: vi.fn(async () => [branch({ name: 'main', current: true })]),
        getStatus: vi.fn(async () => ({ branch: 'main', ahead: 0, behind: 0, staged: [], unstaged: [], untracked: [], conflicted: [], clean: true, detached: false, tracking: null })),
      },
    };
    const { BranchManagerView } = await import('../../src/renderer/views/branch-manager/BranchManagerView');
    render(<BranchManagerView />);
    await waitFor(() => expect(runs).toHaveBeenCalled());
    await waitFor(() => expect(document.querySelector('[aria-label="CI: passed"]')).toBeTruthy());
  });
});

describe('Git Overview loads CI badges (DC-0003 AC-5, review finding 10)', () => {
  it('loads badges when it opens and again on Refresh', async () => {
    vi.resetModules();
    vi.doMock('../../src/renderer/hooks/useEventBus', () => ({ useEventBus: () => {} }));
    const runs = vi.fn(async () => ({ ok: true, data: RUNS }));
    const status = { branch: 'main', tracking: null, ahead: 0, behind: 0, clean: true, detached: false, staged: [], unstaged: [], untracked: [], conflicted: [] };
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
      ci: { runs },
      git: {
        getStatus: vi.fn(async () => status),
        getLog: vi.fn(async () => [entry(SHA_A, 'good commit')]),
        getBranches: vi.fn(async () => []),
        getDiff: vi.fn(async () => ({ raw: '', files: [] })),
        getFileDiff: vi.fn(async () => ({ raw: '', files: [] })),
      },
    };
    const { GitOverviewView } = await import('../../src/renderer/views/git-overview/GitOverviewView');
    const { useCiStore: store } = await import('../../src/renderer/stores/ci');
    render(<GitOverviewView />);
    await waitFor(() => expect(runs).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText('good commit').closest('tr')!.querySelector('[aria-label="CI: passed"]')).toBeTruthy());
    // StatusPanel's refresh button is icon-only (lucide RefreshCw)
    const refresh = document.querySelector('svg.lucide-refresh-cw')?.closest('button') as HTMLButtonElement | undefined;
    expect(refresh).toBeTruthy();
    refresh!.click();
    await waitFor(() => expect(runs).toHaveBeenCalledTimes(2)); // a forced reload, not the 30 s cache
    store.setState(store.getInitialState(), true);
    vi.doUnmock('../../src/renderer/hooks/useEventBus');
  });
});
