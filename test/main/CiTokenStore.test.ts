import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { CiTokenStore } from '../../src/main/services/ci/CiTokenStore';
import { allFileText, fakeCrypto } from './keyTestUtils';

const TOKEN = 'ghp_0123456789abcdefABCDEF0123456789abcd';

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-ci-token-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe('CiTokenStore (DC-0003 AC-6)', () => {
  it('set, has, get, clear round trip encrypted', () => {
    const dir = tmp();
    const logs: string[] = [];
    const store = new CiTokenStore(dir, fakeCrypto(), (m) => logs.push(m));
    expect(store.has()).toBe(false);
    expect(store.get()).toBeUndefined();
    expect(store.set(`  ${TOKEN}  `)).toEqual({ ok: true });
    expect(store.has()).toBe(true);
    expect(store.get()).toBe(TOKEN);
    expect(allFileText(dir)).not.toContain(TOKEN);
    const file = JSON.parse(fs.readFileSync(path.join(dir, 'ci-token.json'), 'utf-8'));
    expect(file.version).toBe(1);
    expect(new CiTokenStore(dir, fakeCrypto(), () => {}).get()).toBe(TOKEN);
    expect(store.clear()).toEqual({ ok: true });
    expect(store.has()).toBe(false);
    expect(store.clear()).toEqual({ ok: true });
    expect(logs.join('\n')).not.toContain(TOKEN);
  });

  it('refuses invalid tokens', () => {
    const store = new CiTokenStore(tmp(), fakeCrypto(), () => {});
    for (const bad of ['', '   ', 'a\nb', 'x'.repeat(4097), 42 as unknown as string]) {
      const res = store.set(bad);
      expect(res.ok).toBe(false);
      expect(res.code).toBe('invalid');
    }
    expect(store.has()).toBe(false);
  });

  it('encryption unavailable: refuses to save and writes nothing', () => {
    const dir = tmp();
    const store = new CiTokenStore(dir, fakeCrypto({ available: false }), () => {});
    const res = store.set(TOKEN);
    expect(res).toMatchObject({ ok: false, code: 'encryption-unavailable' });
    expect(res.message).not.toContain(TOKEN);
    expect(store.isAvailable()).toBe(false);
    expect(fs.existsSync(path.join(dir, 'ci-token.json'))).toBe(false);
  });

  it('unreadable file is not treated as empty', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'ci-token.json'), '{ not json', 'utf-8');
    const logs: string[] = [];
    const store = new CiTokenStore(dir, fakeCrypto(), (m) => logs.push(m));
    expect(store.get()).toBeUndefined();
    expect(store.set(TOKEN)).toMatchObject({ ok: false, code: 'storage-failed' });
    expect(fs.readFileSync(path.join(dir, 'ci-token.json'), 'utf-8')).toBe('{ not json');
    expect(logs.some((l) => l.startsWith('[ci]'))).toBe(true);
  });

  it('a token that cannot be decrypted reads as absent and is not logged', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'ci-token.json'), JSON.stringify({ version: 1, github: Buffer.from('garbage').toString('base64') }), 'utf-8');
    const logs: string[] = [];
    const store = new CiTokenStore(dir, fakeCrypto(), (m) => logs.push(m));
    expect(store.get()).toBeUndefined();
    expect(logs.length).toBe(1);
  });
});
