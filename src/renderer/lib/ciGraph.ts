import type { CiRunDetail, CiState } from '@shared/types/ci';

const MAX_LABEL = 80;

/** Node colours per state; readable in the light and dark Mermaid themes. */
const CLASS_DEFS: Record<CiState, string> = {
  success: 'fill:#dcfce7,stroke:#16a34a,color:#14532d',
  failure: 'fill:#fee2e2,stroke:#dc2626,color:#7f1d1d',
  in_progress: 'fill:#fef3c7,stroke:#d97706,color:#78350f',
  queued: 'fill:#f3f4f6,stroke:#9ca3af,color:#374151',
  cancelled: 'fill:#e5e7eb,stroke:#6b7280,color:#374151,stroke-dasharray:4 2',
  skipped: 'fill:#f9fafb,stroke:#d1d5db,color:#6b7280,stroke-dasharray:4 2',
};

/** A job name as a Mermaid label: entity codes for quotes and angle brackets, one line, at most 80 characters. */
function label(name: string): string {
  const flat = name.replace(/\s*[\r\n]+\s*/g, ' ').trim();
  const short = flat.length > MAX_LABEL ? `${flat.slice(0, MAX_LABEL - 1)}…` : flat;
  return short.replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;');
}

/**
 * The job graph of a run as Mermaid flowchart source (DC-0003): one node per job (`j<id>`, so job
 * names never become syntax), coloured by state, and an arrow from each job to the jobs that need it.
 */
export function jobGraphSource(detail: CiRunDetail): string {
  const lines = ['flowchart LR'];
  if (detail.jobs.length === 0) lines.push('  empty["No jobs yet"]:::queued');
  const ids = new Set(detail.jobs.map((j) => j.id));
  for (const job of detail.jobs) lines.push(`  j${job.id}["${label(job.name)}"]:::${job.state}`);
  for (const [from, to] of detail.edges) if (ids.has(from) && ids.has(to)) lines.push(`  j${from} --> j${to}`);
  for (const [state, style] of Object.entries(CLASS_DEFS)) lines.push(`  classDef ${state} ${style}`);
  return lines.join('\n');
}
