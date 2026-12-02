// How the Docker view words an image's build time (SPEC-0084 AC-1).
import { describe, expect, it } from 'vitest';
import { formatImageAge, formatUtc } from '../../src/renderer/lib/imageAge';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const H = 60 * MIN;

describe('formatImageAge (SPEC-0084)', () => {
  it('formats minutes, hours and days', () => {
    expect(formatImageAge(ago(30 * 1000), NOW)).toBe('built 0 min ago');
    expect(formatImageAge(ago(59 * MIN), NOW)).toBe('built 59 min ago');
    expect(formatImageAge(ago(60 * MIN), NOW)).toBe('built 1 h ago');
    expect(formatImageAge(ago(47 * H + 59 * MIN), NOW)).toBe('built 47 h ago');
    expect(formatImageAge(ago(48 * H), NOW)).toBe('built 2 d ago');
    expect(formatImageAge(ago(110 * 24 * H), NOW)).toBe('built 110 d ago');
  });

  it('gives nothing for a missing or invalid date, and treats a future date as just built', () => {
    expect(formatImageAge(undefined, NOW)).toBe('');
    expect(formatImageAge('not a date', NOW)).toBe('');
    expect(formatImageAge(new Date(NOW + 5 * MIN).toISOString(), NOW)).toBe('built 0 min ago');
  });

  it('formats the exact time in UTC for the hover text', () => {
    expect(formatUtc('2026-11-29T15:54:40.667072474Z')).toBe('2026-11-29 15:54 UTC');
    expect(formatUtc('nope')).toBe('');
  });
});
