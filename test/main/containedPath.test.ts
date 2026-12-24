import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { describe, expect, it, vi } from 'vitest';
import { isWithin, onSameDrive, resolveInside } from '../../src/main/services/containedPath';

const at = (...parts: string[]) => path.resolve(path.sep, ...parts);

describe('isWithin', () => {
  it('accepts the folder and what is below it, also names that start with dots', () => {
    for (const file of [at('ws'), at('ws', 'a'), at('ws', '..a', 'b'), at('ws', '...')]) expect(isWithin(file, at('ws')), file).toBe(true);
    expect(isWithin(at('a'), at())).toBe(true);
  });

  it('refuses a sibling with the same beginning, a parent and another folder', () => {
    for (const file of [at('ws-private'), at('ws-private', 'a'), at(), at('other', 'ws'), at('WS', 'a')]) expect(isWithin(file, at('ws')), file).toBe(false);
  });
});

describe('onSameDrive', () => {
  const same = (file: string, ...roots: string[]) => onSameDrive(file, roots, path.win32);
  it('refuses another drive or network share, which must not even be contacted', () => {
    for (const file of ['D:\\ws\\a', '\\\\host\\share\\a', '\\\\?\\C:\\ws\\a']) expect(same(file, 'C:\\ws'), file).toBe(false);
    expect(same('c:\\ws\\a', 'C:\\ws')).toBe(true);
    // A mapped drive: the root as given and its real path are both fine.
    for (const file of ['Z:\\a', '\\\\Server\\Share\\ws\\a']) expect(same(file, 'Z:\\', '\\\\server\\share\\ws'), file).toBe(true);
  });
});

it('checks the path that is read, also when a link target appears in between', () => {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-contained-')));
  const ws = path.join(base, 'ws');
  fs.mkdirSync(ws);
  const target = path.join(base, 'late');
  fs.symlinkSync(target, path.join(ws, 'link'), 'junction');
  const real = fs.realpathSync.native;
  const spy = vi.spyOn(fs.realpathSync, 'native').mockImplementation(((p: string) => {
    try {
      return real(p);
    } finally {
      if (p.endsWith('link')) fs.mkdirSync(target, { recursive: true });
    }
  }) as typeof real);
  try {
    expect(resolveInside(ws, 'link')).toMatchObject({ ok: false, code: 'outside-workspace' });
  } finally {
    spy.mockRestore();
    fs.rmSync(base, { recursive: true, force: true });
  }
});
