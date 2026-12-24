import type { SpecTicketSummary, SpecVerifyCommand, SpecVerifyProgress, SpecVerifyRunning } from '@shared/types/specTickets';

/*
 * What the views show of a verification in progress (DC-0012). The spec CLI records it; here it
 * only becomes text. Elapsed times are counted from the recorded start times.
 */

const STEP_LABELS: Record<string, string> = {
  'policy-check': 'policy check',
  commands: 'commands',
  trace: 'acceptance criteria',
  policy: 'policy review',
  review: 'independent review',
  'write-up': 'write-up',
};

/** The progress to show for a ticket: a run, an interrupted run or an announced step; else null. */
export function shownProgress(ticket: SpecTicketSummary): SpecVerifyProgress | null {
  const v = ticket.verify;
  if (!v || ticket.archived || ticket.status === 'done') return null;
  return v.state === 'running' || v.state === 'interrupted' || v.step ? v : null;
}

export function stepName(v: SpecVerifyProgress): string {
  return STEP_LABELS[v.step ?? ''] ?? v.step ?? 'unknown step';
}

/** "4 of 5 · independent review · 6m05s"; while commands run, each command shows its own time instead. */
export function stepLine(v: SpecVerifyProgress, now: number): string {
  const elapsed = v.running.length ? null : elapsedSeconds(v.stepStartedAt, now);
  return `${v.stepIndex ?? '?'} of ${v.stepTotal ?? '?'} · ${stepName(v)}${elapsed === null ? '' : ` · ${formatDuration(elapsed)}`}`;
}

/** Whole seconds from `startedAt` to `now`; null when the start is unknown. */
export function elapsedSeconds(startedAt: string | null, now: number): number | null {
  const start = startedAt ? Date.parse(startedAt) : NaN;
  return Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : null;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '?';
  if (seconds < 60) return `${seconds}s`;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m${pad(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h${pad(Math.floor(seconds / 60) % 60)}m`;
}

/** The run's commands that wait for their turn: not started, no result. */
export function queued(v: SpecVerifyProgress): SpecVerifyCommand[] {
  const running = new Set(v.running.map((c) => c.index));
  return v.commands.filter((c) => c.exitCode === null && !running.has(c.index));
}

export function finished(v: SpecVerifyProgress): SpecVerifyCommand[] {
  return v.commands.filter((c) => c.exitCode !== null);
}

export function commandTimes(c: SpecVerifyRunning, now: number): string {
  const elapsed = formatDuration(elapsedSeconds(c.startedAt, now));
  return c.expectedSeconds === null ? `${elapsed}, no estimate` : `${elapsed} of about ${formatDuration(c.expectedSeconds)}`;
}

/** The one line in the ticket table, e.g. "2 of 6 · 3m12s / ~7m40s". */
export function summaryLine(v: SpecVerifyProgress, now: number): string {
  if (v.state === 'interrupted') return 'interrupted';
  const [first, ...more] = v.running;
  if (v.state === 'running' && first) {
    const estimate = first.expectedSeconds === null ? '' : ` / ~${formatDuration(first.expectedSeconds)}`;
    return `${first.index} of ${first.total}${more.length ? ` (+${more.length})` : ''} · ${formatDuration(elapsedSeconds(first.startedAt, now))}${estimate}`;
  }
  return `step ${stepLine(v, now)}`;
}
