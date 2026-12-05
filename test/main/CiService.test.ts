import { describe, expect, it, vi } from 'vitest';
import { CiService, type CiExecFile } from '../../src/main/services/ci/CiService';
import type { CiProvider } from '../../src/main/services/ci/CiProvider';

const TOKEN = 'ghp_savedTokenValue0123456789abcdefABCD';
const GH_TOKEN = 'gho_fromGhCli0123456789abcdefABCDEF01';

/** execFile fake: answers `git remote get-url origin` and `gh auth token`. */
function fakeExec(opts: { origin?: string | Error; gh?: string | Error }) {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const exec: CiExecFile = (cmd, args, _o, cb) => {
    calls.push({ cmd, args });
    const answer = args.includes('remote') ? opts.origin : opts.gh;
    if (answer === undefined || answer instanceof Error) cb(answer ?? Object.assign(new Error('ENOENT'), { code: 'ENOENT' }), '', '');
    else cb(null, answer, '');
  };
  return { exec, calls };
}

function fakeProvider() {
  const seen: Array<string | undefined> = [];
  const provider: CiProvider = {
    id: 'github',
    runs: vi.fn(async (_repo, _branch, token) => {
      seen.push(token);
      return { ok: true, data: [] };
    }),
    run: vi.fn(async () => ({ ok: true, data: undefined })),
    jobLog: vi.fn(async () => ({ ok: true, data: 'log' })),
  };
  return { provider, seen };
}

function service(opts: { origin?: string | Error; gh?: string | Error; saved?: string; provider?: CiProvider; root?: () => string }) {
  const exec = fakeExec(opts);
  const prov = fakeProvider();
  const svc = new CiService({
    provider: opts.provider ?? prov.provider,
    execFile: exec.exec,
    tokens: { get: () => opts.saved },
    workspaceRoot: opts.root ?? (() => 'C:\\work\\repo'),
  });
  return { svc, exec, prov };
}

describe('CiService (DC-0003)', () => {
  it('derives the repository from the origin remote', async () => {
    const { svc, exec } = service({ origin: 'git@github.com:acme/widgets.git\r\n' });
    const res = await svc.status();
    expect(res).toEqual({ ok: true, data: { provider: 'github', repo: 'acme/widgets', auth: 'none' } });
    expect(exec.calls[0]).toEqual({ cmd: 'git', args: ['-C', 'C:\\work\\repo', 'remote', 'get-url', 'origin'] });
  });

  it('non-GitHub origin returns no_repo (AC-7)', async () => {
    for (const origin of ['https://gitlab.com/acme/widgets.git', new Error('no origin')]) {
      const { svc, prov } = service({ origin });
      const res = await svc.runs();
      expect(res.ok).toBe(false);
      expect(res.code).toBe('no_repo');
      expect(prov.provider.runs).not.toHaveBeenCalled();
    }
  });

  it('uses the saved token (AC-6)', async () => {
    const { svc, prov, exec } = service({ origin: 'https://github.com/acme/widgets', saved: TOKEN, gh: GH_TOKEN });
    await svc.runs('main');
    expect(prov.seen).toEqual([TOKEN]);
    expect(exec.calls.some((c) => c.cmd === 'gh')).toBe(false);
    expect((await svc.status()).data?.auth).toBe('token');
  });

  it('falls back to gh auth token (AC-6)', async () => {
    const { svc, prov, exec } = service({ origin: 'https://github.com/acme/widgets', gh: `${GH_TOKEN}\r\n` });
    await svc.runs();
    expect(prov.seen).toEqual([GH_TOKEN]);
    expect(exec.calls.find((c) => c.cmd === 'gh')?.args).toEqual(['auth', 'token']);
    expect((await svc.status()).data?.auth).toBe('gh');
  });

  it('unauthenticated without either (AC-6)', async () => {
    const { svc, prov } = service({ origin: 'https://github.com/acme/widgets', gh: new Error('not logged in') });
    await svc.runs();
    expect(prov.seen).toEqual([undefined]);
    expect((await svc.status()).data?.auth).toBe('none');
    // gh output that is not a token is ignored
    const odd = service({ origin: 'https://github.com/acme/widgets', gh: 'You are not logged into any GitHub hosts.' });
    await odd.svc.runs();
    expect(odd.prov.seen).toEqual([undefined]);
  });

  it('never logs or returns the token (AC-6)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const throwing: CiProvider = {
      id: 'github',
      runs: vi.fn(async () => { throw new Error(`boom ${TOKEN}`); }),
      run: vi.fn(async () => { throw new Error('boom'); }),
      jobLog: vi.fn(async () => { throw new Error('boom'); }),
    };
    const { svc } = service({ origin: 'https://github.com/acme/widgets', saved: TOKEN, provider: throwing });
    const results = [await svc.status(), await svc.runs(), await svc.run(1), await svc.jobLog(2)];
    expect(JSON.stringify(results)).not.toContain(TOKEN);
    expect(warn.mock.calls.flat().join('\n')).not.toContain(TOKEN);
    expect(results.slice(1).every((r) => r.ok === false && r.code === 'unavailable')).toBe(true);
    warn.mockRestore();
  });

  it('follows a workspace switch after reset', async () => {
    let root = 'C:\\a';
    const exec: CiExecFile = (_cmd, args, _o, cb) => cb(null, args[1] === 'C:\\a' ? 'https://github.com/acme/a' : 'https://github.com/acme/b', '');
    const svc = new CiService({ provider: fakeProvider().provider, execFile: exec, tokens: { get: () => undefined }, workspaceRoot: () => root });
    expect((await svc.status()).data?.repo).toBe('acme/a');
    root = 'C:\\b';
    expect((await svc.status()).data?.repo).toBe('acme/b'); // cache is per workspace root
    svc.reset();
    expect((await svc.status()).data?.repo).toBe('acme/b');
  });
});
