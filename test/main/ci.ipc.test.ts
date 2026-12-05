// The ci:* channels validate their arguments and always resolve (DC-0003 AC-6, AC-7).
import { describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { registerCiIpc } from '../../src/main/ipc/ci.ipc';
import type { ConfigService } from '../../src/main/services/ConfigService';
import type { CiService } from '../../src/main/services/ci/CiService';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';

const TOKEN = 'ghp_secretTokenForIpcTests0123456789ab';

function fakeIpcMain() {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const ipcMain = { handle: (channel: string, fn: (...args: unknown[]) => unknown) => handlers.set(channel, fn) };
  const invoke = async (channel: string, ...args: unknown[]) => {
    const h = handlers.get(channel);
    if (!h) throw new Error(`no handler for ${channel}`);
    return h({}, ...args);
  };
  return { ipcMain: ipcMain as unknown as IpcMain, invoke, channels: () => [...handlers.keys()] };
}

function fakeTokens(saved?: string) {
  let value = saved;
  return {
    isAvailable: () => true,
    has: () => Boolean(value),
    get: () => value,
    set: vi.fn((t: string) => {
      value = t;
      return { ok: true };
    }),
    clear: vi.fn(() => {
      value = undefined;
      return { ok: true };
    }),
  };
}

function setup(service: Partial<CiService>, saved?: string) {
  const configService = { getConfig: () => DEFAULT_CONFIG, getConfigDir: () => '/tmp' } as unknown as ConfigService;
  const { ipcMain, invoke, channels } = fakeIpcMain();
  const tokens = fakeTokens(saved);
  registerCiIpc(ipcMain, { configService, tokens, service: service as CiService });
  return { invoke, channels, tokens };
}

const ok = vi.fn(async () => ({ ok: true, data: [] }));

describe('ci.ipc (DC-0003)', () => {
  it('registers the ci channels', () => {
    const { channels } = setup({});
    expect(channels()).toEqual(['ci:status', 'ci:runs', 'ci:run', 'ci:jobLog', 'ci:token:status', 'ci:token:set', 'ci:token:clear']);
  });

  it('every channel resolves with invalid on bad arguments (AC-7)', async () => {
    const service = { runs: vi.fn(ok), run: vi.fn(ok), jobLog: vi.fn(ok) };
    const { invoke } = setup(service);
    for (const [channel, args] of [
      ['ci:runs', [42]],
      ['ci:runs', ['--upload-pack=evil']],
      ['ci:runs', ['bad\nname']],
      ['ci:runs', ['nul\u0000byte']],
      ['ci:runs', ['']],
      ['ci:runs', ['x'.repeat(256)]],
      ['ci:run', ['1']],
      ['ci:run', [0]],
      ['ci:run', [1.5]],
      ['ci:run', [Number.MAX_SAFE_INTEGER + 1]],
      ['ci:jobLog', [-3]],
      ['ci:jobLog', [undefined]],
      ['ci:token:set', [{}]],
    ] as const) {
      const res = (await invoke(channel, ...args)) as { ok: boolean; code?: string };
      expect(res.ok, `${channel} ${JSON.stringify(args)}`).toBe(false);
      expect(res.code).toBe('invalid');
    }
    expect(service.runs).not.toHaveBeenCalled();
    expect(service.run).not.toHaveBeenCalled();
    expect(service.jobLog).not.toHaveBeenCalled();
  });

  it('passes valid arguments through', async () => {
    const service = { runs: vi.fn(ok), run: vi.fn(ok), jobLog: vi.fn(ok) };
    const { invoke } = setup(service);
    await invoke('ci:runs');
    await invoke('ci:runs', 'feat/DC-0003_ci.view');
    // every git-legal branch name, including +, @, # and non-ASCII letters (review finding 6)
    await invoke('ci:runs', 'release/v1+build@2#3');
    await invoke('ci:runs', 'feature/größe');
    await invoke('ci:run', 123);
    await invoke('ci:jobLog', 456);
    expect(service.runs.mock.calls).toEqual([[undefined], ['feat/DC-0003_ci.view'], ['release/v1+build@2#3'], ['feature/größe']]);
    expect(service.run).toHaveBeenCalledWith(123);
    expect(service.jobLog).toHaveBeenCalledWith(456);
  });

  it('a throwing service resolves unavailable (AC-7)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const boom = vi.fn(async () => {
      throw new Error('boom');
    });
    const { invoke } = setup({ status: boom, runs: boom, run: boom, jobLog: boom, authSource: boom });
    for (const [channel, args] of [['ci:status', []], ['ci:runs', []], ['ci:run', [1]], ['ci:jobLog', [1]]] as const) {
      await expect(invoke(channel, ...args)).resolves.toMatchObject({ ok: false, code: 'unavailable' });
    }
    await expect(invoke('ci:token:status')).resolves.toMatchObject({ saved: false, source: 'none' });
    warn.mockRestore();
  });

  it('token status never contains the token (AC-6)', async () => {
    const { invoke, tokens } = setup({ authSource: vi.fn(async () => 'token' as const) }, TOKEN);
    const status = await invoke('ci:token:status');
    expect(status).toEqual({ saved: true, source: 'token', encryptionAvailable: true });
    expect(JSON.stringify(status)).not.toContain(TOKEN);
    expect(await invoke('ci:token:set', 'new-token-value')).toEqual({ ok: true });
    expect(tokens.set).toHaveBeenCalledWith('new-token-value');
    expect(await invoke('ci:token:clear')).toEqual({ ok: true });
  });
});
