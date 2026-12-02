// The AGE column of the Kubernetes tables, worded like kubectl (SPEC-0085).
import { describe, expect, it } from 'vitest';
import { formatK8sAge } from '../../src/renderer/lib/k8sAge';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('formatK8sAge (SPEC-0085)', () => {
  it('formats seconds, minutes, hours and days', () => {
    expect(formatK8sAge(ago(42_000), NOW)).toBe('42s');
    expect(formatK8sAge(ago(66 * 60_000), NOW)).toBe('66m');
    expect(formatK8sAge(ago(119 * 60_000), NOW)).toBe('119m');
    expect(formatK8sAge(ago(120 * 60_000), NOW)).toBe('2h');
    expect(formatK8sAge(ago(47 * 3600_000), NOW)).toBe('47h');
    expect(formatK8sAge(ago(3 * 86_400_000), NOW)).toBe('3d');
  });

  it('gives nothing for a missing or invalid time, and 0s for a future one', () => {
    expect(formatK8sAge('', NOW)).toBe('');
    expect(formatK8sAge('nope', NOW)).toBe('');
    expect(formatK8sAge(new Date(NOW + 5000).toISOString(), NOW)).toBe('0s');
  });
});
