// The k8s:* channels check "Kubernetes Enabled" first and pass the saved context (SPEC-0085).
import { describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { registerKubernetesIpc } from '../../src/main/ipc/kubernetes.ipc';
import type { ConfigService } from '../../src/main/services/ConfigService';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';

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

function setup(infra: Partial<typeof DEFAULT_CONFIG.infrastructure>) {
  const config = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, ...infra } };
  const configService = { getConfig: () => config } as unknown as ConfigService;
  const execFile = vi.fn((_cmd: string, args: string[], _opts: unknown, cb: (e: null, out: string, err: string) => void) => {
    if (args.join(' ') === 'config get-contexts -o name') return cb(null, 'docker-desktop\nk3d-dev\n', '');
    if (args.join(' ') === 'config current-context') return cb(null, 'docker-desktop\n', '');
    cb(null, '{"items":[]}', '');
  });
  const { ipcMain, invoke, channels } = fakeIpcMain();
  registerKubernetesIpc(ipcMain, { configService, execFile });
  return { invoke, execFile, channels };
}

describe('kubernetes.ipc (SPEC-0085)', () => {
  it('returns disabled without calling kubectl when Kubernetes is off (SPEC-0085 AC-7)', async () => {
    const { invoke, execFile, channels } = setup({ kubernetesEnabled: false });
    expect(channels()).toEqual(['k8s:contexts', 'k8s:status', 'k8s:namespaces', 'k8s:list', 'k8s:logs']);
    for (const [channel, args] of [
      ['k8s:contexts', []],
      ['k8s:status', ['docker-desktop']],
      ['k8s:namespaces', ['docker-desktop']],
      ['k8s:list', ['docker-desktop', 'pods', '']],
      ['k8s:logs', ['docker-desktop', 'default', 'web']],
    ] as const) {
      expect(await invoke(channel, ...args)).toEqual({ ok: false, code: 'disabled', message: 'Kubernetes is disabled in Settings.' });
    }
    expect(execFile).not.toHaveBeenCalled();
  });

  it('k8s:contexts passes the saved context (SPEC-0085 AC-6)', async () => {
    const { invoke } = setup({ kubernetesEnabled: true, kubernetesContext: 'k3d-dev' });
    expect(await invoke('k8s:contexts')).toEqual({ ok: true, data: { contexts: ['docker-desktop', 'k3d-dev'], current: 'docker-desktop', selected: 'k3d-dev' } });
  });

  it('rejects arguments that are not strings', async () => {
    const { invoke, execFile } = setup({ kubernetesEnabled: true });
    expect((await invoke('k8s:list', 42, 'pods', '')) as { code: string }).toMatchObject({ ok: false, code: 'invalid' });
    expect((await invoke('k8s:logs', 'docker-desktop', 'default', 'web', 7)) as { code: string }).toMatchObject({ ok: false, code: 'invalid' });
    expect(execFile).not.toHaveBeenCalled();
  });
});
