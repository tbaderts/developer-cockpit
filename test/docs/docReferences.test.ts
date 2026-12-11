import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/**
 * DC-0007: references from code and specs/ documents to the design documents in spec/ must resolve.
 * In code files only comments are read (string literals are data, e.g. fixture paths); Markdown and
 * JSON and YAML files are read whole.
 *
 * Limits (accepted in the DC-0007 design): a block comment that follows code on the same line, block
 * comment lines that do not start with `*`, and named sections such as "(Spec Tickets)" are not
 * checked; only `§N` sections are. The root README and spec/ itself are covered by docs-check LINKS.
 */

const REPO = path.resolve(__dirname, '..', '..');
const SPEC = path.join(REPO, 'spec');

/** `spec/<name>.md`, optionally followed by a section `§N` or `§N.M`. */
const REF = /\bspec\/([\w.-]+\.md)(?:\s*§\s*(\d+(?:\.\d+)*))?/g;
const RETIRED = /source-spec/i;
const CODE = /\.(ts|tsx|js|mjs|cjs)$/;
const SCANNED = /\.(ts|tsx|js|mjs|cjs|md|json|ya?ml)$/;

const headingCache = new Map<string, string[] | null>();
/** Numbers of the numbered headings of spec/<name> (`## 7.` → "7", `### 7.5 …` → "7.5"), or null if absent. */
function sectionsOf(name: string): string[] | null {
  if (!headingCache.has(name)) {
    const file = path.join(SPEC, name);
    headingCache.set(
      name,
      fs.existsSync(file)
        ? [...fs.readFileSync(file, 'utf8').matchAll(/^#{1,6}\s+(\d+(?:\.\d+)*)[.\s]/gm)].map((m) => m[1])
        : null,
    );
  }
  return headingCache.get(name)!;
}

/** The part of a code line that is a comment, or '' when the line has none. */
function commentOf(line: string): string {
  const t = line.trim();
  if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return t;
  const i = line.indexOf(' //');
  return i >= 0 ? line.slice(i) : '';
}

/** Findings `<label>:<line>: <message>` for one file's text. */
function scanText(label: string, text: string, isCode: boolean): { findings: string[]; refs: number } {
  const findings: string[] = [];
  let refs = 0;
  text.split(/\r?\n/).forEach((line, i) => {
    const part = isCode ? commentOf(line) : line;
    if (!part) return;
    const at = `${label}:${i + 1}`;
    if (RETIRED.test(part)) findings.push(`${at}: mentions "source-spec"; point at spec/06-storyboards.md instead`);
    for (const m of part.matchAll(REF)) {
      refs++;
      const sections = sectionsOf(m[1]);
      if (sections === null) findings.push(`${at}: spec/${m[1]} does not exist`);
      else if (m[2] && !sections.includes(m[2])) findings.push(`${at}: spec/${m[1]} has no section ${m[2]}`);
    }
  });
  return { findings, refs };
}

function filesUnder(rel: string, skip: string[]): string[] {
  const dir = path.join(REPO, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = `${rel}/${e.name}`;
    if (skip.some((s) => r.startsWith(s))) return [];
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : filesUnder(r, skip);
    return SCANNED.test(e.name) ? [r] : [];
  });
}

const SKIP = ['src/renderer/public/', 'test/fixtures/'];
const scanned = () => [
  ...['src', 'e2e', 'scripts', 'test'].flatMap((d) => filesUnder(d, SKIP)),
  'specs/README.md',
  'specs/project.md',
];

describe('references to spec/ documents', () => {
  it('the scanner reports a missing file, a missing section and source-spec, with file and line', () => {
    const sample = [
      '// see spec/99-gone.md',
      // Built so this file's own scan does not read the sample as a comment.
      'const a = 1; /' + '/ spec/06-storyboards.md §42',
      '/* source-spec §1 */',
      "write('spec/07-extra.md', 'fixture');",
      ' * ok: spec/06-storyboards.md §7.5',
    ].join('\n');
    const { findings, refs } = scanText('x.ts', sample, true);
    expect(findings).toEqual([
      'x.ts:1: spec/99-gone.md does not exist',
      'x.ts:2: spec/06-storyboards.md has no section 42',
      'x.ts:3: mentions "source-spec"; point at spec/06-storyboards.md instead',
    ]);
    expect(refs).toBe(3);
  });

  it("the repository's references to spec/ documents resolve", () => {
    const files = scanned();
    expect(files.length).toBeGreaterThan(300);
    let refs = 0;
    const findings = files.flatMap((rel) => {
      const r = scanText(rel, fs.readFileSync(path.join(REPO, rel), 'utf8'), CODE.test(rel));
      refs += r.refs;
      return r.findings;
    });
    expect(findings).toEqual([]);
    expect(refs).toBeGreaterThanOrEqual(13);
  });

  it('the storyboard and CI comments point at the current documents', () => {
    const storyboards = [
      'src/main/storyboards/assets.ts',
      'src/main/storyboards/svgSafety.ts',
      'src/main/storyboards/cli/checkStoryboards.ts',
      'src/main/storyboards/EvidenceService.ts',
      'src/main/storyboards/LinkIndexService.ts',
      'src/main/storyboards/StoryboardAiService.ts',
      'src/main/storyboards/StoryboardExportService.ts',
      'src/shared/storyboards/ids.ts',
      'src/shared/storyboards/labels.ts',
      'src/shared/storyboards/mermaid.ts',
      'src/shared/storyboards/validate.ts',
    ];
    const read = (rel: string) => fs.readFileSync(path.join(REPO, rel), 'utf8');
    for (const f of storyboards) expect(read(f), f).toContain('spec/06-storyboards.md §');
    expect(read('src/main/services/ci/CiProvider.ts')).toContain('spec/02-architecture.md');
  });
});
