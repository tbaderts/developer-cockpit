// The File Explorer reads the workspace only, also through links (DC-0017).
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FsService } from '../../src/main/services/FsService';

const windows = process.platform === 'win32';
/** A folder link; a junction on Windows, which needs no special right. */
const linkDir = (target: string, link: string) => fs.symlinkSync(target, link, 'junction');

let base: string;
let ws: string;
let service: FsService;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-fs-'));
  ws = path.join(base, 'ws');
  for (const dir of ['ws/docs', 'ws-private/sub']) fs.mkdirSync(path.join(base, dir), { recursive: true });
  fs.writeFileSync(path.join(ws, 'docs', 'a b.md'), 'inside');
  fs.writeFileSync(path.join(base, 'ws-private', 'secret.txt'), 'SECRET');
  fs.writeFileSync(path.join(base, 'ws-private', 'sub', 'deep.txt'), 'SECRET');
  service = new FsService(ws);
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  fs.rmSync(base, { recursive: true, force: true });
});

function expectRefused(requested: string) {
  for (const result of [service.readDir(requested), service.readFile(requested), service.stat(requested)]) {
    expect(result, requested).toEqual({ ok: false, code: 'outside-workspace', message: 'This path is outside the workspace.' });
  }
  expect(warn).toHaveBeenCalled();
  expect(warn.mock.calls.every(([m]) => String(m).startsWith('[fs] refused'))).toBe(true);
}

describe('FsService', () => {
  it('refuses a sibling folder with the same beginning', () => {
    for (const p of [path.join(base, 'ws-private'), path.join(base, 'ws-private', 'secret.txt'), '../ws-private/secret.txt', base, path.join(base, 'ws-private', 'missing')]) expectRefused(p);
  });

  it('refuses links that lead outside', () => {
    linkDir(path.join(base, 'ws-private'), path.join(ws, 'out'));
    // A missing file behind the link is refused too, so nobody learns what exists there.
    for (const p of ['out/missing', 'out/missing/deeper', 'out/secret.txt/below', 'out', 'out/secret.txt', 'out/sub', 'out/sub/deep.txt', path.join(ws, 'out', 'secret.txt')]) expectRefused(p);
    linkDir(path.join(ws, 'out'), path.join(ws, 'docs', 'twice'));
    expectRefused('docs/twice/secret.txt');
  });

  it.skipIf(windows)('refuses a link to a file outside', () => {
    fs.symlinkSync(path.join(base, 'ws-private', 'secret.txt'), path.join(ws, 'link.txt'));
    expectRefused('link.txt');
  });

  it('follows links inside', () => {
    linkDir(path.join(ws, 'docs'), path.join(ws, 'inner'));
    expect(service.readFile('inner/a b.md')).toEqual({ ok: true, value: 'inside' });
    const list = service.readDir('inner');
    expect(list.ok && list.value).toEqual([
      { name: 'a b.md', path: path.join(ws, 'inner', 'a b.md'), isDirectory: false, isFile: true, extension: '.md', size: 6 },
    ]);
    expect(service.stat('inner')).toMatchObject({ ok: true, value: { isDirectory: true } });
  });

  it('works when the root is a link', () => {
    const link = path.join(base, 'to-ws');
    linkDir(ws, link);
    service = new FsService(link);
    const list = service.readDir(link);
    expect(list.ok && list.value.map((e) => e.path)).toEqual([path.join(link, 'docs')]);
    expect(service.readFile(path.join(link, 'docs', 'a b.md'))).toEqual({ ok: true, value: 'inside' });
    expect(service.readFile('docs/a b.md')).toEqual({ ok: true, value: 'inside' });
    expect(service.readFile(path.join(fs.realpathSync.native(ws), 'docs', 'a b.md'))).toEqual({ ok: true, value: 'inside' });
    expectRefused('../ws-private/secret.txt');
  });

  it('lists folders first, without dot files and node_modules', () => {
    for (const name of ['.git', 'node_modules', 'zeta']) fs.mkdirSync(path.join(ws, name));
    fs.writeFileSync(path.join(ws, 'alpha.txt'), 'x');
    const list = service.readDir(ws);
    expect(list.ok && list.value.map((e) => e.name)).toEqual(['docs', 'zeta', 'alpha.txt']);
  });

  it('answers a missing file and an unreadable path without throwing', () => {
    expect(service.readDir('missing')).toEqual({ ok: true, value: [] });
    expect(service.readFile('missing.txt')).toMatchObject({ ok: false, code: 'not-found' });
    expect(service.stat('missing.txt')).toMatchObject({ ok: false, code: 'not-found' });
    expect(service.readFile('docs')).toMatchObject({ ok: false, code: 'unreadable' });
    expect(service.readDir('docs/a b.md')).toMatchObject({ ok: false, code: 'unreadable' });
    expect(service.readFile(undefined as unknown as string)).toMatchObject({ ok: false, code: 'unreadable' });
    expect(service.readFile('a\0b')).toMatchObject({ ok: false, code: 'unreadable' });
  });
});
