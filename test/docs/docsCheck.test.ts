import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { parse as parseYaml } from 'yaml';
// @ts-expect-error -- a plain ES-module script without type declarations
import { checkRepo, navLabels, schemaKeys, svgProblems } from '../../scripts/docs-check/docs-check.mjs';

/** DC-0004: the documentation check (scripts/docs-check) and the repository's own documentation. */

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'docs-check', 'docs-check.mjs');
const CONFIG = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'docs-check', 'docs-check.config.json'), 'utf8'));
const VALID = path.join(REPO, 'test', 'fixtures', 'docs-check', 'valid');

type Finding = { file: string; rule: string; message: string };
const check = (root: string): Finding[] => checkRepo(root, CONFIG).errors;
const rules = (errors: Finding[]) => errors.map((e) => `${e.file} [${e.rule}]`);

const temps: string[] = [];
afterEach(() => {
  while (temps.length) fs.rmSync(temps.pop()!, { recursive: true, force: true });
});

/** A copy of the valid fixture, changed by `mutate`. */
function fixture(mutate: (write: (rel: string, text: string) => void, read: (rel: string) => string) => void): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-check-'));
  temps.push(dir);
  fs.cpSync(VALID, dir, { recursive: true });
  const write = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  const read = (rel: string) => fs.readFileSync(path.join(dir, rel), 'utf8');
  mutate(write, read);
  return dir;
}

const runCli = (args: string[]) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }) };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: `${err.stdout}${err.stderr}` };
  }
};

const GOOD_SVG = (extra = '', first = '<rect x="0" y="0" width="200" height="100" fill="#ffffff"/>') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" role="img" aria-label="x">${first}${extra}</svg>`;

describe('docs-check rules on fixtures', () => {
  it('the valid fixture has no findings', () => {
    expect(check(VALID)).toEqual([]);
  });

  it('SECTIONS and SVG-COUNT flag a README without them', () => {
    const dir = fixture((write, read) => {
      write('README.md', read('README.md').replace('## Architecture', '## Design').replace('![A view](spec/images/three.svg)', ''));
    });
    expect(rules(check(dir))).toEqual(['README.md [SECTIONS]', 'README.md [SVG-COUNT]']);
    expect(check(dir)[0].message).toContain('## Architecture');
  });

  it('SECTIONS and MISSING report a missing License section, link or file', () => {
    // Line endings as a Windows checkout (core.autocrlf) gives them, so the cases hold in CI too.
    const crlf = (text: string) => text.replace(/\r?\n/g, '\r\n');
    const noSection = fixture((write, read) => write('README.md', crlf(read('README.md')).replace(/\r?\n## License\r?\n[\s\S]*$/, '\r\n')));
    expect(rules(check(noSection))).toEqual(['README.md [SECTIONS]']);
    expect(check(noSection)[0].message).toContain('## License');
    expect(runCli(['--root', noSection]).code).toBe(1);

    const noLink = fixture((write, read) => write('README.md', crlf(read('README.md')).replace('[MIT](LICENSE).', 'MIT.')));
    expect(rules(check(noLink))).toEqual(['README.md [SECTIONS]']);
    expect(check(noLink)[0].message).toContain('does not link LICENSE');
    expect(runCli(['--root', noLink]).code).toBe(1);

    const noFile = fixture(() => {});
    fs.rmSync(path.join(noFile, 'LICENSE'));
    expect(rules(check(noFile)).sort()).toEqual(['LICENSE [MISSING]', 'README.md [LINKS]']);
    expect(check(noFile).find((e) => e.rule === 'MISSING')?.message).toContain('LICENSE');
    expect(runCli(['--root', noFile]).code).toBe(1);
  });

  it('svgProblems accepts the house style and rejects unsafe SVGs', () => {
    expect(svgProblems(GOOD_SVG())).toEqual([]);
    expect(svgProblems(GOOD_SVG('', '<style>@media (prefers-color-scheme: dark) { text { fill: #fff } }</style><text>a</text>'))).toEqual([]);
    const bad: Record<string, string> = {
      script: GOOD_SVG('<script>alert(1)</script>'),
      foreignObject: GOOD_SVG('<foreignObject width="1" height="1"></foreignObject>'),
      image: GOOD_SVG('<image href="#x" width="1" height="1"/>'),
      handler: GOOD_SVG('<circle r="1" onload="x()"/>'),
      externalHref: GOOD_SVG('<use href="https://example.com/a.svg#b"/>'),
      noViewBox: GOOD_SVG().replace(' viewBox="0 0 200 100"', ''),
      malformed: GOOD_SVG('<g><circle r="1"></g>'),
      transparentBackground: GOOD_SVG('', '<rect x="0" y="0" width="200" height="100" fill="none"/>'),
      smallBackground: GOOD_SVG('', '<rect x="0" y="0" width="50" height="100" fill="#fff"/>'),
    };
    for (const [name, svg] of Object.entries(bad)) {
      expect(svgProblems(svg), name).not.toEqual([]);
    }
  });

  it('SVG-RULES reports an embedded SVG with a script, by file', () => {
    const dir = fixture((write) => write('spec/images/two.svg', GOOD_SVG('<script>x</script>')));
    expect(rules(check(dir))).toEqual(['spec/images/two.svg [SVG-RULES]']);
  });

  it('LINKS reports a broken relative link', () => {
    const dir = fixture((write, read) => write('spec/01-intro.md', `${read('spec/01-intro.md')}\nSee [gone](missing.md#part) and \`[code](nope.md)\`.\n`));
    const errors = check(dir);
    expect(rules(errors)).toEqual(['spec/01-intro.md [LINKS]']);
    expect(errors[0].message).toContain('missing.md');
  });

  it('LINKS checks reference-style links and the exact case of the target', () => {
    const dir = fixture((write, read) => write('spec/01-intro.md', `${read('spec/01-intro.md')}
See [the index][idx] and [the readme][ok] and ![Upper](Images/One.svg).

[idx]: gone.md
[ok]: README.md "Index"
`));
    const errors = check(dir);
    expect(rules(errors)).toEqual(['spec/01-intro.md [LINKS]', 'spec/01-intro.md [LINKS]']);
    expect(errors.map((e) => e.message).join('\n')).toMatch(/gone\.md[\s\S]*Images\/One\.svg|Images\/One\.svg[\s\S]*gone\.md/);
  });

  it('RETIRED and ABSENT report retired terms and forbidden files', () => {
    const dir = fixture((write, read) => {
      write('spec/01-intro.md', `${read('spec/01-intro.md')}\nThe Flight Deck view.\n`);
      write('spec/disclaim.txt', 'legal text');
    });
    const errors = check(dir);
    expect(rules(errors)).toEqual(['spec/01-intro.md [RETIRED]', 'spec/disclaim.txt [ABSENT]']);
    expect(errors[0].message).toMatch(/line \d+ .*"Flight Deck"/);
  });

  it('VIEWS and CONFIG-KEYS report undocumented views and keys', () => {
    const dir = fixture((write, read) => {
      write('src/renderer/stores/navigation.ts', read('src/renderer/stores/navigation.ts').replace(
        '];',
        "  { id: 'gamma', label: 'Gamma', group: 'Two', icon: 'G' },\n];",
      ));
      write('src/shared/projectConfig.ts', read('src/shared/projectConfig.ts').replace(
        '  project: z.object({ name: z.string() }),',
        '  project: z.object({ name: z.string() }),\n  watch: z.array(z.string()).default([]),',
      ));
    });
    const errors = check(dir);
    expect(rules(errors)).toEqual(['README.md [CONFIG-KEYS]', 'README.md [VIEWS]']);
    expect(errors.find((e) => e.rule === 'VIEWS')!.message).toContain('Gamma');
    expect(errors.find((e) => e.rule === 'CONFIG-KEYS')!.message).toContain('watch');
  });

  it('VIEWS and CONFIG-KEYS read sources with Windows line endings', () => {
    const dir = fixture((write, read) => {
      for (const f of ['src/renderer/stores/navigation.ts', 'src/shared/projectConfig.ts', 'README.md', 'cockpit.yaml']) {
        write(f, read(f).replace(/\r?\n/g, '\r\n'));
      }
    });
    expect(check(dir)).toEqual([]);
    expect(navLabels(fs.readFileSync(path.join(dir, 'src/renderer/stores/navigation.ts'), 'utf8'))).toEqual(['Alpha', 'Beta View']);
    expect(schemaKeys(fs.readFileSync(path.join(dir, 'src/shared/projectConfig.ts'), 'utf8'))).toEqual(['project', 'monitoring']);
  });

  it('INDEX reports an unindexed document and a wrong knowledge-base root', () => {
    const dir = fixture((write, read) => {
      write('spec/07-extra.md', '# Extra\n');
      write('cockpit.yaml', read('cockpit.yaml').replace('root: spec', 'root: docs'));
    });
    const errors = check(dir);
    expect(rules(errors)).toEqual(['cockpit.yaml [INDEX]', 'spec/README.md [INDEX]']);
    expect(errors.find((e) => e.file === 'spec/README.md')!.message).toContain('07-extra.md');
  });

  it('the CLI exits 1 with file and rule, 0 when clean, 2 on bad usage', () => {
    const clean = runCli(['--root', VALID]);
    expect(clean.code).toBe(0);
    expect(clean.out).toContain('docs-check: 0 error(s)');

    const broken = fixture((write, read) => write('README.md', read('README.md').replace('## Overview', '## Intro')));
    const failed = runCli(['--root', broken]);
    expect(failed.code).toBe(1);
    expect(failed.out).toMatch(/^ERROR README\.md \[SECTIONS\]: /m);

    expect(runCli(['--bogus']).code).toBe(2);
    expect(runCli(['--root', path.join(VALID, 'does-not-exist')]).code).toBe(2);
  });
});

describe('docs-check on this repository', () => {
  it('the source parsers match the real NAV_ITEMS and schema', async () => {
    const { NAV_ITEMS } = await import('../../src/renderer/stores/navigation');
    const { projectConfigSchema } = await import('../../src/shared/projectConfig');
    const nav = fs.readFileSync(path.join(REPO, CONFIG.views.source), 'utf8');
    const schema = fs.readFileSync(path.join(REPO, CONFIG.configKeys.source), 'utf8');
    expect(navLabels(nav)).toEqual(NAV_ITEMS.map((i: { label: string }) => i.label));
    expect(schemaKeys(schema)).toEqual(Object.keys(projectConfigSchema.shape));
  });

  it('the repository passes docs-check', () => {
    expect(check(REPO).map((e) => `${e.file} [${e.rule}]: ${e.message}`)).toEqual([]);
    expect(CONFIG.readme.minSvg).toBeGreaterThanOrEqual(3);
    expect(CONFIG.readme.sections).toEqual(['Overview', 'Architecture', 'Features', 'Getting started', 'Configuration', 'Documentation', 'Development workflow', 'License']);
    expect(CONFIG.readme.sectionLinks).toEqual({ License: 'LICENSE' });
    expect(CONFIG.required).toContain('LICENSE');
  });

  it('CI runs docs-check in its own job', () => {
    const ci = parseYaml(fs.readFileSync(path.join(REPO, '.github', 'workflows', 'ci.yml'), 'utf8'));
    expect(ci.on.push.branches).toContain('main');
    expect(ci.on).toHaveProperty('pull_request');
    const job = ci.jobs.docs;
    expect(job).toBeDefined();
    expect(job['continue-on-error']).toBeFalsy();
    const step = job.steps.find((s: { run?: string }) => s.run?.trim() === 'node scripts/docs-check/docs-check.mjs');
    expect(step).toBeDefined();
    expect(step['continue-on-error']).toBeFalsy();
  });
});
