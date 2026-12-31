import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const REPO = path.resolve(__dirname, '..', '..');
const SRC = path.join(REPO, 'src');
/** Packaging files at the repository root (DC-0006): the app id and package metadata users see. */
const PACKAGING = ['electron-builder.yml', 'package.json'];
/** The logo files (DC-0021): shown on GitHub and in the README. */
const LOGO_FILES = ['banner', 'logo-dark', 'logo-light', 'link-preview', 'icon'].map((n) => `spec/images/${n}.svg`);
const TEXT = /\.(ts|tsx|js|mjs|cjs|html|css|json|md)$/;
/** Generated or vendored assets copied in at build time; not written by us. */
const SKIP = [path.join('renderer', 'public', 'excalidraw-assets')];

/** "oms" as a word, or as the start of oms-/oms_ names ("rooms" and "atoms" do not count). */
const PROJECT_NAME = /(?<![a-z0-9])oms(?![a-z0-9])/i;
/** camelCase and PascalCase names such as omsCoreUrl or OmsHealth. */
const PROJECT_IDENT = /(?<![A-Za-z0-9])[oO]ms[A-Z]/;
const mentions = (line: string) => PROJECT_NAME.test(line) || PROJECT_IDENT.test(line);

/** `<label>:<line>: <text>` for every line of `text` that names the project. */
function hitsIn(label: string, text: string): string[] {
  const hits: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (mentions(line)) hits.push(`${label}:${i + 1}: ${line.trim()}`);
  });
  return hits;
}

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (SKIP.some((s) => full.includes(s))) return [];
    if (e.isDirectory()) return files(full);
    return TEXT.test(e.name) ? [full] : [];
  });
}

describe('the cockpit carries no project-specific names (SPEC-0076 AC-6)', () => {
  it('srcHasNoOmsReferences', () => {
    const all = files(SRC);
    expect(all.length).toBeGreaterThan(100);
    const hits = all.flatMap((file) => hitsIn(path.relative(SRC, file), fs.readFileSync(file, 'utf8')));
    expect(hits).toEqual([]);
  });

  it('the packaging files carry no project-specific names', () => {
    const hits = PACKAGING.flatMap((file) => hitsIn(file, fs.readFileSync(path.join(REPO, file), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('the logo files carry no project-specific names', () => {
    const hits = LOGO_FILES.flatMap((file) => hitsIn(file, fs.readFileSync(path.join(REPO, file), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('hitsIn reports the file and line of an OMS name', () => {
    expect(hitsIn('electron-builder.yml', 'productName: X\nappId: com.oms.x\n')).toEqual(['electron-builder.yml:2: appId: com.oms.x']);
  });

  it('the pattern catches the forms it is meant to catch', () => {
    for (const s of ['OMS', 'the oms', 'oms-core', 'oms_orders', '"oms"', 'OMS-DRIFT', 'omsCoreUrl', 'OmsHealth']) expect(mentions(s), s).toBe(true);
    for (const s of ['rooms', 'atoms-x', 'customs_y', 'omission', 'roomsList']) expect(mentions(s), s).toBe(false);
  });
});

/**
 * DC-0010: the tests, fixtures and e2e seeds use a project-neutral sample project (Acme Shop), not the
 * OMS the cockpit was built in. Besides OMS names, order-management domain terms are flagged; generic
 * words a shop also uses ("order", "fill", "state") are not.
 */
const DOMAIN_TERM = new RegExp(
  '\\b(' +
    [
      'venues?', 'traders?', 'order[-_ ]?(lifecycle|state|capture|cancellation|events?)',
      'Order(Create|Accept)(Cmd|Command\\w*)', 'OrderMessage', 'Order(Capture|Replay)Service', 'OrderEventAppender',
      'OrderService', 'outbox\\w*', 'ExecutionService', 'time to (ack|market)', 'order management',
      // Trading samples without "oms" in them (added after the DC-0010 review).
      'UNACK', 'PendingCancel', 'buy[- ]gold', 'precious[- ]metals', 'route[- ]to[- ]market', 'market instruction',
      'exchange[-_ ]simulator', 'blotter', 'spot[- ](fx[- ])?trade', 'FIX gateways?',
    ].join('|') +
    ')\\b',
  'i',
);
const flagged = (line: string) => mentions(line) || DOMAIN_TERM.test(line);

interface Allowance { file: string; line: RegExp; reason: string }

/** Intended mentions: the file (repository-relative, forward slashes), a pattern for the line, and why. */
const ALLOWED: Allowance[] = [
  { file: 'test/main/noProjectSpecifics.test.ts', line: /./, reason: "the guard's own patterns and samples" },
  { file: 'scripts/docs-check/docs-check.config.json', line: /^\s*"(oms-|omsCoreUrl|OmsHttpService)/, reason: "docs-check's list of forbidden OMS names" },
  { file: 'scripts/docs-check/docs-check.mjs', line: /A port of the oms/, reason: 'history pointer: where docs-check came from' },
  { file: 'test/main/packaging.test.ts', line: /PREVIOUS_APP_ID = 'com\.oms\.developer-cockpit'/, reason: "DC-0006 pins the installer GUID to the previous app id" },
  { file: 'test/main/ConfigService.test.ts', line: /omsCoreUrl/, reason: 'the real legacy setting old config.json files carry and load() drops' },
  { file: 'test/fixtures/spec-toolkit/tools/spec.mjs', line: /oms-ui(: frontend| → oms-ui)/, reason: 'engine code, copied verbatim from the toolkit' },
  { file: 'test/main/AiService.test.ts', line: /not\.toMatch\(\/\\bOMS\\b\|order management/, reason: 'guard: the AI prompts name no project' },
  { file: 'test/main/RequirementsService.test.ts', line: /const LEGACY = /, reason: 'guard: the legacy knowledge-base folder names must not return to src/' },
  { file: 'test/shared/projectConfig.test.ts', line: /not\.toMatch\(\/\(\?<!\[a-z0-9\]\)oms/, reason: 'guard: the generated cockpit.yaml names no project' },
];

/** Flagged lines not covered by an allowance, and allowances that cover nothing (`stale: …`). */
function sampleDataHits(files: { label: string; text: string }[], allowed: Allowance[]): string[] {
  const used = new Set<Allowance>();
  const hits: string[] = [];
  for (const { label, text } of files) {
    text.split(/\r?\n/).forEach((line, i) => {
      if (!flagged(line)) return;
      const allowance = allowed.find((a) => a.file === label && a.line.test(line));
      if (allowance) used.add(allowance);
      else hits.push(`${label}:${i + 1}: ${line.trim()}`);
    });
  }
  return [...hits, ...allowed.filter((a) => !used.has(a)).map((a) => `stale: ${a.file} ${a.line}`)];
}

const SAMPLE_TEXT = /\.(ts|tsx|js|mjs|cjs|html|css|json|md|yaml|yml|http|avsc|txt)$/;

function sampleFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.name === 'node_modules' || SKIP.some((s) => full.includes(s))) return [];
    if (e.isDirectory()) return sampleFiles(full);
    return SAMPLE_TEXT.test(e.name) ? [full] : [];
  });
}

describe('test and e2e sample data is project-neutral (DC-0010)', () => {
  it('sampleDataHits reports names and terms with file and line, and skips allowed lines', () => {
    const text = "const a = 'oms-core';\r\nlanes: ['venue']\r\nconst legacy = 'omsCoreUrl';\r\nconst fine = 'order rooms';";
    const allowed = [{ file: 'x.ts', line: /legacy/, reason: 'sample' }];
    expect(sampleDataHits([{ label: 'x.ts', text }], allowed)).toEqual([
      "x.ts:1: const a = 'oms-core';",
      "x.ts:2: lanes: ['venue']",
    ]);
    for (const s of ['Trader', 'order-lifecycle', 'ORDER_STATE', 'OrderCreateCmd', 'OutboxRelay', 'Order Capture']) expect(flagged(s), s).toBe(true);
    for (const s of ['NEW -> UNACK', 'PendingCancel', 'buy-gold-mobile', 'Buy gold', 'precious-metals', 'route-to-market', 'Market instruction', 'exchange-simulator', 'Blotter', 'Spot FX trade', 'fx/spot-trade', 'FIX gateways']) expect(flagged(s), s).toBe(true);
    for (const s of ['order', 'orders', 'fill', 'ordered state', 'checkout', 'payment provider', 'an exchange whose answer is empty', 'supermarket']) expect(flagged(s), s).toBe(false);
  });

  it('a stale allowance is reported', () => {
    const allowed = [{ file: 'x.ts', line: /oms-core/, reason: 'sample' }];
    expect(sampleDataHits([{ label: 'x.ts', text: 'nothing here' }], allowed)).toEqual(['stale: x.ts /oms-core/']);
  });

  it('the repository has no OMS sample data outside the allow-list', () => {
    const all = ['src', 'test', 'e2e', 'scripts'].flatMap((d) => sampleFiles(path.join(REPO, d)));
    expect(all.length).toBeGreaterThan(300);
    const files = all.map((f) => ({ label: path.relative(REPO, f).split(path.sep).join('/'), text: fs.readFileSync(f, 'utf8') }));
    expect(sampleDataHits(files, ALLOWED)).toEqual([]);
  });

  it('no host-repository tests remain (DC-0010)', () => {
    expect(fs.existsSync(path.join(REPO, 'test', 'main', 'omsSampleConfig.test.ts'))).toBe(false);
    const calls = sampleFiles(path.join(REPO, 'test')).flatMap((f) =>
      [...fs.readFileSync(f, 'utf8').matchAll(/hostHas\(\s*'([^']*)'/g)].map((m) => `${path.basename(f)}: ${m[1]}`));
    expect(calls.filter((c) => mentions(c.split(': ')[1]))).toEqual([]);
  });
});
