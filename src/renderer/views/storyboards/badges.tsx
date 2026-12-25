import React from 'react';
import { cn } from '@/lib/utils';
import type { DriftStatus, StoryStatus, TrustTier } from '@shared/types/storyboards';

const pill = 'inline-flex items-center rounded-full border px-1.5 py-px text-[10px] font-medium leading-4';

export function StatusBadge({ status }: { status: StoryStatus }) {
  const tone = status === 'stable' ? 'border-success/40 text-success' : status === 'deprecated' ? 'border-muted-foreground/40 line-through' : 'border-info/40 text-info';
  return <span className={cn(pill, tone)}>{status}</span>;
}

export function TrustBadge({ trust }: { trust: TrustTier }) {
  const tone = trust === 'human-verified' ? 'border-success/40 text-success' : trust === 'evidenced' ? 'border-info/40 text-info' : 'border-muted-foreground/40 text-muted-foreground';
  return <span className={cn(pill, tone)} title="Trust tier from the evidence card">{trust}</span>;
}

export function DriftBadge({ drift }: { drift: DriftStatus }) {
  const tone = drift === 'current' ? 'border-success/40 text-success' : 'border-warning/50 text-warning';
  return <span className={cn(pill, tone)} title="Implementation drift since the pinned commit">{drift}</span>;
}
