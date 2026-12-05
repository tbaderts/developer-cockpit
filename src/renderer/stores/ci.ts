import { create } from 'zustand';
import { isActive, type CiJob, type CiResult, type CiRun, type CiRunDetail, type CiState, type CiStatus } from '@shared/types/ci';

export type CiFilter = 'all' | 'current';

/** How long badge data is reused before Branch Manager or Git Overview asks again. */
export const BADGE_TTL_MS = 30_000;

/**
 * State of the read-only Builds view and the CI badges (DC-0003). `refresh()` skips while a refresh
 * is running; answers for a filter or selection that changed meanwhile are dropped; after a failed
 * refresh the last data stays (`connectionLost`). Polling stops after a rate-limit answer until the
 * next manual refresh.
 */
interface CiStoreState {
  status: CiStatus | null;
  runs: CiRun[];
  loaded: boolean;
  filter: CiFilter;
  currentBranch: string;
  selectedRunId: number | null;
  detail: CiRunDetail | null;
  detailError: string | null;
  expandedJobId: number | null;
  log: string | null;
  logError: string | null;
  /** Shown while there is no data to keep. */
  error: { code?: string; message: string } | null;
  connectionLost: boolean;
  /** Rate limited: no automatic refresh until a manual one. */
  paused: boolean;
  busy: boolean;
  badgeRuns: CiRun[];
  badgesLoadedAt: number;

  init: () => Promise<void>;
  /** `manual`: the Refresh button (also lifts a rate-limit pause); `reinit`: re-read status and branch (view opened). */
  refresh: (opts?: { manual?: boolean; reinit?: boolean }) => Promise<void>;
  setFilter: (filter: CiFilter) => Promise<void>;
  select: (runId: number) => Promise<void>;
  toggleJob: (job: CiJob) => Promise<void>;
  hasActive: () => boolean;
  loadBadges: (force?: boolean) => Promise<void>;
}

const ci = () => window.cockpit.ci;

export const useCiStore = create<CiStoreState>((set, get) => {
  // Every request of the view runs one after the other (AC-4): a poll tick is skipped while one is
  // busy; a user action (filter, selection, job log) waits for the running one.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => undefined);
    return next;
  };

  const failed = (res: CiResult<unknown>) => {
    const error = { code: res.code, message: res.message ?? 'Unknown error' };
    set({ error, connectionLost: get().loaded, paused: res.code === 'rate_limited' });
  };

  /** The checked-out branch, read again on each refresh (a checkout may have happened meanwhile). */
  const readBranch = async () => {
    try {
      const git = await window.cockpit.git.getStatus();
      if (git?.branch) set({ currentBranch: git.branch });
    } catch {
      // keep the last known branch
    }
  };

  const loadRuns = async () => {
    const { filter, currentBranch } = get();
    const res = await ci().runs(filter === 'current' && currentBranch ? currentBranch : undefined);
    if (get().filter !== filter) return; // the filter changed while this was in flight
    if (!res.ok) return failed(res);
    set({ runs: res.data ?? [], loaded: true, error: null, connectionLost: false, paused: false });
  };

  const loadDetail = async (runId: number) => {
    const res = await ci().run(runId);
    if (get().selectedRunId !== runId) return;
    if (res.ok && res.data) set({ detail: res.data, detailError: null });
    else set({ detailError: res.message ?? 'The run could not be loaded.', ...(res.code === 'rate_limited' ? { paused: true } : {}) });
  };

  const init = async () => {
    const [status] = await Promise.all([ci().status(), readBranch()]);
    if (!status.ok || !status.data) return failed(status);
    set({ status: status.data });
    await loadRuns();
  };

  return {
    status: null,
    runs: [],
    loaded: false,
    filter: 'all',
    currentBranch: '',
    selectedRunId: null,
    detail: null,
    detailError: null,
    expandedJobId: null,
    log: null,
    logError: null,
    error: null,
    connectionLost: false,
    paused: false,
    busy: false,
    badgeRuns: [],
    badgesLoadedAt: 0,

    init: () => serial(init),

    refresh: async ({ manual = false, reinit = false } = {}) => {
      if (get().busy) return;
      set({ busy: true });
      try {
        await serial(async () => {
          if (reinit || !get().status) return init();
          const selected = get().selectedRunId;
          await readBranch();
          // One after the other, detail last: a rate-limited detail answer keeps polling paused (re-review finding 1).
          await loadRuns();
          if (selected !== null) await loadDetail(selected);
        });
        if (manual && get().error?.code !== 'rate_limited') set({ paused: false });
      } finally {
        set({ busy: false });
      }
    },

    setFilter: async (filter) => {
      if (filter === get().filter) return;
      // The other filter's runs are not shown under this filter's label, also not after a failure.
      set({ filter, runs: [], loaded: false, error: null, connectionLost: false });
      await serial(async () => {
        await readBranch();
        await loadRuns();
      });
    },

    select: async (runId) => {
      set({ selectedRunId: runId, detail: null, detailError: null, expandedJobId: null, log: null, logError: null });
      await serial(() => loadDetail(runId));
    },

    toggleJob: async (job) => {
      if (get().expandedJobId === job.id) return set({ expandedJobId: null, log: null, logError: null });
      set({ expandedJobId: job.id, log: null, logError: null });
      if (job.state !== 'failure') return;
      const res = await serial(() => ci().jobLog(job.id));
      if (get().expandedJobId !== job.id) return;
      if (res.ok) set({ log: res.data ?? '' });
      else set({ logError: res.message ?? 'The log could not be read.' });
    },

    hasActive: () => {
      const { runs, detail, paused } = get();
      if (paused) return false;
      return runs.some((r) => isActive(r.state)) || (detail !== null && (isActive(detail.run.state) || detail.jobs.some((j) => isActive(j.state))));
    },

    loadBadges: async (force = false) => {
      if (!force && Date.now() - get().badgesLoadedAt < BADGE_TTL_MS) return;
      set({ badgesLoadedAt: Date.now() });
      try {
        const res = await ci().runs();
        // Badges are a hint: without CI data (no GitHub origin, offline) rows simply show none.
        set({ badgeRuns: res.ok ? res.data ?? [] : [] });
      } catch {
        set({ badgeRuns: [] });
      }
    },
  };
});

/** The latest run's state for a branch (a remote branch matches without its `<remote>/` prefix). */
export function latestStateForBranch(runs: CiRun[], branch: string, remote = false): CiState | undefined {
  const name = remote ? branch.replace(/^[^/]+\//, '') : branch;
  let best: CiRun | undefined;
  for (const r of runs) if (r.branch === name && (!best || Date.parse(r.createdAt) > Date.parse(best.createdAt))) best = r;
  return best?.state;
}

/** The latest run's state for a commit (full or abbreviated SHA). */
export function stateForCommit(runs: CiRun[], sha: string): CiState | undefined {
  if (sha.length < 7) return undefined;
  let best: CiRun | undefined;
  for (const r of runs) if (r.sha.startsWith(sha) && (!best || Date.parse(r.createdAt) > Date.parse(best.createdAt))) best = r;
  return best?.state;
}
