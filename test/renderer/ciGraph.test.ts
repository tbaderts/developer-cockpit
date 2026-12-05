import { describe, expect, it } from 'vitest';
import { jobGraphSource } from '@/lib/ciGraph';
import type { CiJob, CiRunDetail, CiState } from '@shared/types/ci';

const job = (id: number, name: string, state: CiState): CiJob => ({ id, name, state, startedAt: null, durationMs: null, steps: [], url: '' });

function detail(jobs: CiJob[], edges: Array<[number, number]> = []): CiRunDetail {
  return {
    run: { id: 1, workflow: 'CI', title: 't', branch: 'main', sha: 'a'.repeat(40), event: 'push', state: 'in_progress', createdAt: '', durationMs: null, url: '' },
    jobs,
    edges,
    graphSource: edges.length ? 'workflow' : 'none',
    finished: 0,
    total: jobs.length,
  };
}

describe('jobGraphSource (DC-0003 AC-2)', () => {
  it('one node per job with its state class', () => {
    const src = jobGraphSource(detail([job(10, 'lint', 'success'), job(11, 'test', 'failure'), job(12, 'build', 'in_progress'), job(13, 'deploy', 'queued'), job(14, 'docs', 'skipped'), job(15, 'old', 'cancelled')]));
    const lines = src.split('\n');
    expect(lines[0]).toBe('flowchart LR');
    expect(lines).toContain('  j10["lint"]:::success');
    expect(lines).toContain('  j11["test"]:::failure');
    expect(lines).toContain('  j12["build"]:::in_progress');
    expect(lines).toContain('  j13["deploy"]:::queued');
    expect(lines).toContain('  j14["docs"]:::skipped');
    expect(lines).toContain('  j15["old"]:::cancelled');
    for (const state of ['success', 'failure', 'in_progress', 'queued', 'skipped', 'cancelled']) {
      expect(lines.some((l) => l.startsWith(`  classDef ${state} `))).toBe(true);
    }
  });

  it('one edge per dependency', () => {
    const src = jobGraphSource(detail([job(1, 'a', 'success'), job(2, 'b', 'success'), job(3, 'c', 'queued')], [[1, 3], [2, 3]]));
    const edges = src.split('\n').filter((l) => l.includes('-->'));
    expect(edges).toEqual(['  j1 --> j3', '  j2 --> j3']);
  });

  it('ignores edges to unknown jobs', () => {
    const src = jobGraphSource(detail([job(1, 'a', 'success')], [[1, 99]]));
    expect(src).not.toContain('-->');
  });

  it('escapes labels', () => {
    const src = jobGraphSource(detail([job(1, 'say "hi" <script>alert(1)</script>\nnext', 'success'), job(2, 'x'.repeat(120), 'queued')]));
    const node = src.split('\n').find((l) => l.startsWith('  j1['))!;
    expect(node).toBe('  j1["say #quot;hi#quot; #lt;script#gt;alert(1)#lt;/script#gt; next"]:::success');
    const long = src.split('\n').find((l) => l.startsWith('  j2['))!;
    expect(long.length).toBeLessThan(110);
    expect(long).toContain('…');
  });

  it('an empty run renders a placeholder node', () => {
    expect(jobGraphSource(detail([]))).toContain('empty["No jobs yet"]');
  });
});
