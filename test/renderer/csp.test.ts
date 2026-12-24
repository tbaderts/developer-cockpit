import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/** The page's Content-Security-Policy, directive name → sources. */
function csp(): Map<string, string[]> {
  const html = fs.readFileSync(path.resolve(__dirname, '../../src/renderer/index.html'), 'utf8');
  const content = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1];
  if (!content) throw new Error('no CSP meta tag in index.html');
  return new Map(
    content.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const [name, ...sources] = d.split(/\s+/);
      return [name, sources] as [string, string[]];
    }),
  );
}

describe('renderer CSP', () => {
  it('connect-src allows only the page itself (DC-0016)', () => {
    expect(csp().get('connect-src')).toEqual(["'self'"]);
  });
});
