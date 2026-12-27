import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/**
 * DC-0020: the Monitoring view reads one PromQL query API. The source it had before is gone. The only
 * lines that may still name that source tell the owner of an old cockpit.yaml what to rename, and test that.
 */
const REPO = path.resolve(__dirname, '..', '..');
/** Split, so that this file does not match itself. */
const REMOVED = new RegExp('prom' + 'etheus', 'i');
const TEXT = /\.(ts|tsx|js|mjs|cjs|html|css|json|md|ya?ml|svg)$/;
/** Dependencies, build output, vendored assets and the ticket history. */
const SKIP = new Set(['node_modules', 'dist', '.git', 'specs', 'test-results', 'excalidraw-assets', 'package-lock.json']);
const ALLOWED = ['src/shared/projectConfig.ts', 'test/shared/projectConfig.test.ts'];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return [];
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return files(full);
    return TEXT.test(e.name) ? [full] : [];
  });
}

const rel = (file: string) => path.relative(REPO, file).split(path.sep).join('/');

describe('the removed metrics source (DC-0020)', () => {
  const all = files(REPO).map((file) => ({ file: rel(file), lines: fs.readFileSync(file, 'utf8').split(/\r?\n/) }));

  it('is named nowhere but in the rename message and its test', () => {
    expect(all.length).toBeGreaterThan(100);
    const hits = all.flatMap(({ file, lines }) =>
      ALLOWED.includes(file) ? [] : lines.flatMap((line, i) => (REMOVED.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 160)}`] : [])),
    );
    expect(hits).toEqual([]);
  });

  it('the schema names it on the one line that rejects the old key', () => {
    const lines = all.find((f) => f.file === ALLOWED[0])!.lines.filter((l) => REMOVED.test(l));
    expect(lines.map((l) => l.trim())).toEqual([expect.stringMatching(/^\w+Url: removed\('.*use monitoring\.metricsUrl'\),$/)]);
  });
});
