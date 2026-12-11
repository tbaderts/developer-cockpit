import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

const REPO = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const normalise = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();

const COPYRIGHT = 'Copyright (c) 2026 Toni Badertscher';

/** The standard MIT License (SPDX `MIT`, as on opensource.org and choosealicense.com). */
const MIT = `MIT License

${COPYRIGHT}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const exists = (rel: string) => fs.existsSync(path.join(REPO, rel));

describe('licence', () => {
  it("LICENSE is the standard MIT text with the project's copyright line", () => {
    expect(exists('LICENSE')).toBe(true);
    expect(normalise(read('LICENSE'))).toBe(MIT);
  });

  it('package.json and its lock declare MIT', () => {
    expect(JSON.parse(read('package.json')).license).toBe('MIT');
    expect(JSON.parse(read('package-lock.json')).packages[''].license).toBe('MIT');
  });

  it('the installer carries the same copyright as LICENSE', () => {
    const copyright = parse(read('electron-builder.yml')).copyright;
    expect(copyright).toBe(COPYRIGHT);
    expect(exists('LICENSE') && normalise(read('LICENSE')).split('\n')[2]).toBe(copyright);
  });

  it('the README License section links LICENSE', () => {
    const readme = read('README.md').replace(/\r\n/g, '\n');
    const section = readme.split(/^## /m).find((s) => s.startsWith('License\n'));
    expect(section).toBeDefined();
    expect(section).toContain('](LICENSE)');
  });
});
