import React from 'react';
import { cn } from '@/lib/utils';
import type { CiState } from '@shared/types/ci';

export const CI_STATE_LABEL: Record<CiState, string> = {
  success: 'passed',
  failure: 'failed',
  in_progress: 'running',
  queued: 'queued',
  cancelled: 'cancelled',
  skipped: 'skipped',
};

const DOT: Record<CiState, string> = {
  success: 'bg-success',
  failure: 'bg-destructive',
  in_progress: 'bg-warning animate-pulse',
  queued: 'bg-muted-foreground/70',
  cancelled: 'bg-muted-foreground',
  skipped: 'bg-muted-foreground/40',
};

const TEXT: Record<CiState, string> = {
  success: 'text-success',
  failure: 'text-destructive',
  in_progress: 'text-warning',
  queued: 'text-muted-foreground',
  cancelled: 'text-muted-foreground',
  skipped: 'text-muted-foreground',
};

/** A CI state as a coloured dot, with its label unless `compact` (DC-0003). */
export function CiBadge({ state, compact = false, className }: { state: CiState; compact?: boolean; className?: string }) {
  const label = CI_STATE_LABEL[state];
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1 text-xs font-medium', TEXT[state], className)}
      aria-label={`CI: ${label}`}
      title={`CI: ${label}`}
      data-testid="ci-badge"
    >
      <span className={cn('inline-block h-2 w-2 rounded-full', DOT[state])} />
      {!compact && label}
    </span>
  );
}
