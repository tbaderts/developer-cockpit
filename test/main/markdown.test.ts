// Front matter is YAML only; no other language is evaluated or parsed (DC-0015).
import * as fs from 'fs';
import * as path from 'path';
import matter from 'gray-matter';
import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '../../src/main/services/markdown';
import { COCKPIT_ROOT } from '../fixtures/workspace';

const ran = globalThis as unknown as { __ran?: boolean };

describe('parseMarkdown', () => {
  it.each(['js', 'javascript', 'JS', ' js', ' JavaScript ', 'json', 'coffee', 'toml', 'constructor', '__proto__', 'yaml js'])('refuses every language but YAML: "%s"', (language) => {
    delete ran.__ran;
    for (const eol of ['\n', '\r\n']) {
      for (const bom of ['', '\uFEFF']) {
        expect(() => parseMarkdown(`${bom}---${language}${eol}{ "a": (globalThis.__ran = true) }${eol}---${eol}body`)).toThrow(
          `front matter language "${language.trim().toLowerCase()}" is not supported, only YAML`,
        );
      }
    }
    expect(ran.__ran).toBeUndefined();
  });

  it('refuses a first line without a line break, and shortens a long word', () => {
    expect(() => parseMarkdown('---js')).toThrow('"js"');
    expect(() => parseMarkdown(`---${'x'.repeat(500)}`)).toThrow(`"${'x'.repeat(20)}"`);
  });

  it.each([
    ['YAML', '---\ntitle: A\ndate: 2026-01-02\ntags: [a, b]\n---\n\n# A\n'],
    ['named yaml', '---yaml\ntitle: A\n---\nbody'],
    ['named yaml in capitals after a space', '--- YAML\ntitle: A\n---\nbody'],
    ['named yml', '---yml\ntitle: A\n---\nbody'],
    ['spaces after the dashes', '---  \ntitle: A\n---\nbody'],
    ['empty front matter', '---\n---\nbody'],
    ['only comments', '---\n# note\n---\nbody'],
    ['no front matter', '# A\n\n---\n\ntext\n'],
    ['four dashes', '----\ntitle: A\n----\nbody'],
    ['Windows line endings', '---\r\ntitle: A\r\n---\r\nbody\r\n'],
    ['byte order mark', '\uFEFF---\ntitle: A\n---\nbody'],
    ['missing end', '---\ntitle: A\n'],
    ['empty file', ''],
    ['only dashes', '---'],
  ])('reads YAML as gray-matter does: %s', (_name, raw) => {
    const expected = matter(raw, {});
    expect(parseMarkdown(raw)).toEqual({ data: expected.data, content: expected.content });
  });

  it('throws for invalid YAML every time', () => {
    for (let i = 0; i < 3; i++) expect(() => parseMarkdown('---\na: [\n---\nbody of a repeated read')).toThrow();
  });
});

it('only markdown.ts imports gray-matter', () => {
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const src = path.join(COCKPIT_ROOT, 'src');
  const importers = files(src).filter((f) => /['"]gray-matter['"]/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(src, f).replace(/\\/g, '/'));
  expect(importers).toEqual(['main/services/markdown.ts']);
});
