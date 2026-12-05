import React, { useEffect } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, RefreshCw, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CiBadge } from '@/components/CiBadge';
import { MermaidDiagram } from '@/components/MermaidDiagram';
import { jobGraphSource } from '@/lib/ciGraph';
import { useCiStore, type CiFilter } from '@/stores/ci';
import { cn } from '@/lib/utils';
import type { CiAuthSource, CiJob, CiRunDetail } from '@shared/types/ci';

/** How often the view refreshes while a run is queued or in progress (AC-4). */
export const POLL_MS = 10_000;
/**
 * Without a token GitHub allows 60 requests an hour and counts unchanged (304) answers too, so the
 * view polls once a minute instead.
 */
export const POLL_MS_NO_TOKEN = 60_000;

const AUTH_LABEL: Record<CiAuthSource, string> = {
  token: 'saved token',
  gh: 'gh CLI token',
  none: 'no token (public repositories only)',
};

const FILTERS: { id: CiFilter; label: string }[] = [
  { id: 'all', label: 'All branches' },
  { id: 'current', label: 'Current branch' },
];

const th = 'px-3 py-2';
const td = 'px-3 py-2';

/** 125 000 → "2m 5s"; 3 720 000 → "1h 2m"; null → "–". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return '–';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function since(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const mins = Math.floor((Date.now() - t) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h ago`;
  return `${Math.floor(mins / (24 * 60))}d ago`;
}

/**
 * Read-only CI view (DC-0003): the workspace repository's GitHub Actions runs, a run's job graph
 * (Mermaid), its jobs and steps, and the log tail of a failed job. Refreshes every 10 s while a run
 * is queued or in progress, and not at all otherwise.
 */
export function BuildsView() {
  const s = useCiStore();
  const { refresh, hasActive } = s;
  const pollMs = s.status?.auth === 'none' ? POLL_MS_NO_TOKEN : POLL_MS;

  // Opening the view reads the CI status (token source) and the checked-out branch again: both may
  // have changed while it was closed (Settings, a checkout).
  useEffect(() => {
    void refresh({ reinit: true });
  }, [refresh]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (hasActive()) void refresh();
    }, pollMs);
    return () => clearInterval(interval);
  }, [refresh, hasActive, pollMs]);

  const noData = !s.loaded;

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold">Builds</h1>
          <p className="text-sm text-muted-foreground" data-testid="ci-repo">
            {s.status ? `${s.status.repo} · GitHub Actions · ${AUTH_LABEL[s.status.auth]}` : 'CI workflow runs of this workspace'}
          </p>
        </div>
        <div role="group" aria-label="Branch filter" className="flex rounded-md border border-border">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className={cn('px-3 py-1 text-sm', s.filter === f.id ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-muted/50')}
              aria-pressed={s.filter === f.id}
              onClick={() => void s.setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh({ manual: true })} disabled={s.busy} aria-label="Refresh">
          <RefreshCw className={cn('h-4 w-4', s.busy && 'animate-spin')} />
        </Button>
      </div>

      {s.error && noData && (
        <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground" data-testid="ci-error">
          <Workflow className="h-12 w-12 opacity-30" />
          <p className="text-sm">{s.error.message}</p>
        </div>
      )}

      {s.error && !noData && (
        <p
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
          data-testid={s.error.code === 'unavailable' ? 'ci-connection-lost' : 'ci-refresh-error'}
        >
          {s.error.code === 'unavailable' ? `Connection lost — showing the last data. ${s.error.message}` : `${s.error.message} Showing the last data.`}
        </p>
      )}

      {!s.loaded && !s.error && <p className="text-sm text-muted-foreground">Loading runs…</p>}

      {s.loaded && (
        <div className="overflow-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                {['State', 'Workflow', 'Title', 'Branch', 'Commit', 'Event', 'Duration', 'Started'].map((c) => (
                  <th key={c} className={th}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.runs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                    No workflow runs yet.
                  </td>
                </tr>
              )}
              {s.runs.map((r) => (
                <tr
                  key={r.id}
                  className={cn('cursor-pointer border-b border-border last:border-0 hover:bg-muted/50', s.selectedRunId === r.id && 'bg-muted')}
                  onClick={() => void s.select(r.id)}
                >
                  <td className={td}>
                    <CiBadge state={r.state} />
                  </td>
                  <td className={cn(td, 'font-medium')}>{r.workflow}</td>
                  <td className={cn(td, 'max-w-xs truncate')} data-testid="ci-run-title">
                    {r.title}
                  </td>
                  <td className={cn(td, 'font-mono text-xs')}>{r.branch}</td>
                  <td className={cn(td, 'font-mono text-xs text-muted-foreground')}>{r.sha.slice(0, 7)}</td>
                  <td className={cn(td, 'text-xs text-muted-foreground')}>{r.event}</td>
                  <td className={cn(td, 'text-xs')}>{formatDuration(r.durationMs)}</td>
                  <td className={cn(td, 'text-xs text-muted-foreground')}>{since(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {s.selectedRunId !== null && <RunDetail />}
    </div>
  );
}

function RunDetail() {
  const { detail, detailError } = useCiStore();
  if (detailError && !detail) return <p className="text-sm text-red-600 dark:text-red-400">{detailError}</p>;
  if (!detail) return <p className="text-sm text-muted-foreground">Loading the run…</p>;
  return (
    <div className="space-y-3 rounded-md border border-border p-4" data-testid="ci-run-detail">
      <div className="flex flex-wrap items-center gap-3">
        <CiBadge state={detail.run.state} />
        <span className="font-medium">
          {detail.run.workflow} · {detail.run.title}
        </span>
        <span className="text-sm text-muted-foreground">
          {detail.finished} of {detail.total} jobs finished
        </span>
        {detail.run.url && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => void window.cockpit.shell.openExternal(detail.run.url)}>
            <ExternalLink className="mr-1 h-4 w-4" /> Open on GitHub
          </Button>
        )}
      </div>
      <MermaidDiagram source={jobGraphSource(detail)} />
      {detail.graphSource === 'none' && detail.jobs.length > 1 && (
        <p className="text-xs text-muted-foreground">Job dependencies are not shown: the workflow file could not be read.</p>
      )}
      <JobList detail={detail} />
    </div>
  );
}

function JobList({ detail }: { detail: CiRunDetail }) {
  const { expandedJobId, toggleJob } = useCiStore();
  return (
    <ul className="divide-y divide-border rounded-md border border-border">
      {detail.jobs.map((job) => (
        <li key={job.id}>
          <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50" onClick={() => void toggleJob(job)}>
            {expandedJobId === job.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <CiBadge state={job.state} compact />
            <span className="font-medium">{job.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">{formatDuration(job.durationMs)}</span>
          </button>
          {expandedJobId === job.id && <JobDetail job={job} />}
        </li>
      ))}
    </ul>
  );
}

function JobDetail({ job }: { job: CiJob }) {
  const { log, logError } = useCiStore();
  return (
    <div className="space-y-2 px-9 pb-3">
      <ol className="space-y-1 text-sm" data-testid={`ci-steps-${job.id}`}>
        {job.steps.length === 0 && <li className="text-xs text-muted-foreground">No steps reported.</li>}
        {job.steps.map((st) => (
          <li key={st.number} className="flex items-center gap-2">
            <CiBadge state={st.state} className="w-20" />
            <span>{st.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">{formatDuration(st.durationMs)}</span>
          </li>
        ))}
      </ol>
      {job.state === 'failure' && (
        <div className="rounded-md border border-border">
          <div className="border-b border-border px-3 py-1 text-xs text-muted-foreground">Log · last 200 lines</div>
          <div className="max-h-96 overflow-auto p-3">
            {logError ? (
              <p className="text-xs text-red-600 dark:text-red-400">{logError}</p>
            ) : log === null ? (
              <p className="text-xs text-muted-foreground">Loading…</p>
            ) : (
              <pre className="whitespace-pre-wrap break-all font-mono text-xs" data-testid="ci-log">
                {log || '(empty)'}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
