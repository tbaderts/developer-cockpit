// @vitest-environment jsdom
// The read-only Kubernetes view (SPEC-0085): header, pods, namespace filter, sub-tabs, pod logs,
// context switching, refresh, and the disabled / unreachable states.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KubernetesView } from '../../src/renderer/views/kubernetes/KubernetesView';
import { useKubernetesStore } from '../../src/renderer/stores/kubernetes';
import { DEFAULT_CONFIG, type CockpitConfig } from '../../src/shared/types/config';
import type { K8sPod } from '../../src/shared/types/kubernetes';

const created = new Date(Date.now() - 66 * 60_000).toISOString();
const pod = (o: Partial<K8sPod> & { name: string }): K8sPod => ({
  namespace: 'kube-system', status: 'Running', ready: '1/1', restarts: 0, created, node: 'desktop-control-plane',
  containers: ['main'], healthy: true, ...o,
});
const PODS = [
  pod({ name: 'coredns-1', containers: ['coredns'] }),
  pod({ name: 'web', namespace: 'default', status: 'CrashLoopBackOff', ready: '0/2', restarts: 7, containers: ['app', 'sidecar'], healthy: false }),
];

function setup(opts: { enabled?: boolean; contexts?: string[]; pods?: K8sPod[]; failAfter?: number; statusFail?: string } = {}) {
  const config: CockpitConfig = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, kubernetesEnabled: opts.enabled ?? true } };
  let calls = 0;
  const unreachable = { ok: false, code: 'unavailable', message: 'Unable to connect to the server: refused' };
  const k8s = {
    contexts: vi.fn(async () => ({ ok: true, data: { contexts: opts.contexts ?? ['docker-desktop', 'k3d-dev'], current: 'docker-desktop', selected: 'docker-desktop' } })),
    status: vi.fn(async (context: string) =>
      opts.statusFail ? { ok: false, code: 'unavailable', message: opts.statusFail } : { ok: true, data: { context, serverVersion: 'v1.36.1', nodesReady: 1, nodesTotal: 1 } }),
    namespaces: vi.fn(async () => ({ ok: true, data: ['default', 'kube-system'] })),
    list: vi.fn(async (_c: string, kind: string, ns: string) => {
      calls++;
      if (opts.failAfter !== undefined && calls > opts.failAfter) return unreachable;
      if (kind === 'deployments') return { ok: true, data: [{ name: 'coredns', namespace: 'kube-system', ready: '2/2', upToDate: 2, available: 2, created }] };
      if (kind === 'services') return { ok: true, data: [{ name: 'kube-dns', namespace: 'kube-system', type: 'ClusterIP', clusterIP: '10.96.0.10', ports: '53/UDP,53/TCP,9153/TCP' }] };
      const pods = opts.pods ?? PODS;
      return { ok: true, data: ns ? pods.filter((p) => p.namespace === ns) : pods };
    }),
    logs: vi.fn(async (_c: string, _ns: string, name: string, container?: string) =>
      name === 'gone' ? { ok: false, code: 'unavailable', message: 'pods "gone" not found' } : { ok: true, data: `log of ${name}/${container ?? 'default'}\n` }),
  };
  const save = vi.fn(async () => ({ ok: true }));
  (window as unknown as { cockpit: Record<string, unknown> }).cockpit = { config: { load: vi.fn(async () => config), save }, k8s };
  render(<KubernetesView />);
  return { k8s, save };
}

const select = (label: string) => screen.getByRole('combobox', { name: label }) as HTMLSelectElement;
const tab = (name: string) => within(screen.getByRole('group', { name: 'Resource kind' })).getByRole('button', { name });

describe('KubernetesView (SPEC-0085)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    useKubernetesStore.setState(useKubernetesStore.getInitialState(), true);
  });

  it('SPEC-0085 AC-1: shows the context, cluster summary and pods', async () => {
    const { k8s } = setup();
    expect(await screen.findByText('coredns-1')).toBeTruthy();
    expect(select('Context').value).toBe('docker-desktop');
    expect(screen.getByTestId('k8s-cluster-summary').textContent).toBe('v1.36.1 · 1/1 nodes ready');
    const row = screen.getByText('coredns-1').closest('tr')!;
    expect([...row.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['coredns-1', 'kube-system', 'Running', '1/1', '0', '66m', 'desktop-control-plane']);
    expect(k8s.list).toHaveBeenCalledWith('docker-desktop', 'pods', '');
    expect(select('Namespace').value).toBe('');
  });

  it('SPEC-0085 AC-2: filters by namespace and back to all', async () => {
    const { k8s } = setup();
    await screen.findByText('web');
    fireEvent.change(select('Namespace'), { target: { value: 'kube-system' } });
    await waitFor(() => expect(screen.queryByText('web')).toBeNull());
    expect(k8s.list).toHaveBeenLastCalledWith('docker-desktop', 'pods', 'kube-system');
    expect(screen.getByText('coredns-1')).toBeTruthy();
    fireEvent.change(select('Namespace'), { target: { value: '' } });
    expect(await screen.findByText('web')).toBeTruthy();
    expect(k8s.list).toHaveBeenLastCalledWith('docker-desktop', 'pods', '');
  });

  it('SPEC-0085 AC-3: highlights restarts and unhealthy pods only', async () => {
    setup();
    await screen.findByText('web');
    expect(screen.getByTestId('k8s-unhealthy-default-web').textContent).toBe('CrashLoopBackOff');
    expect(screen.getByTestId('k8s-restarts-default-web').textContent).toBe('7');
    expect(screen.queryByTestId('k8s-unhealthy-kube-system-coredns-1')).toBeNull();
    expect(screen.queryByTestId('k8s-restarts-kube-system-coredns-1')).toBeNull();
  });

  it('SPEC-0085 AC-4: shows deployments and services sub-tabs', async () => {
    const { k8s } = setup();
    await screen.findByText('coredns-1');
    fireEvent.click(tab('Deployments'));
    const dep = (await screen.findByText('coredns')).closest('tr')!;
    expect([...dep.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['coredns', 'kube-system', '2/2', '2', '2', '66m']);
    expect(k8s.list).toHaveBeenLastCalledWith('docker-desktop', 'deployments', '');
    fireEvent.click(tab('Services'));
    const svc = (await screen.findByText('kube-dns')).closest('tr')!;
    expect([...svc.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['kube-dns', 'kube-system', 'ClusterIP', '10.96.0.10', '53/UDP,53/TCP,9153/TCP']);
    expect(tab('Services').getAttribute('aria-pressed')).toBe('true');
  });

  it('SPEC-0085 AC-5: opens pod logs and switches container', async () => {
    const { k8s } = setup({ pods: [...PODS, pod({ name: 'gone', namespace: 'default' })] });
    fireEvent.click(await screen.findByRole('button', { name: 'web' }));
    const panel = await screen.findByTestId('k8s-log-panel');
    await waitFor(() => expect(within(panel).getByText(/log of web\/app/)).toBeTruthy());
    expect(k8s.logs).toHaveBeenLastCalledWith('docker-desktop', 'default', 'web', 'app');
    fireEvent.change(within(panel).getByRole('combobox', { name: 'Container' }), { target: { value: 'sidecar' } });
    await waitFor(() => expect(within(panel).getByText(/log of web\/sidecar/)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'coredns-1' }));
    await waitFor(() => expect(within(screen.getByTestId('k8s-log-panel')).getByText(/log of coredns-1/)).toBeTruthy());
    // one container: no selector
    expect(within(screen.getByTestId('k8s-log-panel')).queryByRole('combobox', { name: 'Container' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'gone' }));
    expect(await screen.findByText('pods "gone" not found')).toBeTruthy();
  });

  it('SPEC-0085 AC-6: switching context reloads and saves the choice', async () => {
    const { k8s, save } = setup();
    await screen.findByText('coredns-1');
    fireEvent.change(select('Context'), { target: { value: 'k3d-dev' } });
    await waitFor(() => expect(k8s.list).toHaveBeenLastCalledWith('k3d-dev', 'pods', ''));
    expect(k8s.status).toHaveBeenLastCalledWith('k3d-dev');
    expect(k8s.namespaces).toHaveBeenLastCalledWith('k3d-dev');
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ infrastructure: expect.objectContaining({ kubernetesContext: 'k3d-dev' }) }));
    expect(select('Context').value).toBe('k3d-dev');
  });

  it('SPEC-0085 AC-7: disabled notice without cluster calls', async () => {
    const { k8s } = setup({ enabled: false });
    expect(await screen.findByText('Kubernetes is disabled. Enable it in Settings → Infrastructure.')).toBeTruthy();
    expect(k8s.contexts).not.toHaveBeenCalled();
    expect(k8s.list).not.toHaveBeenCalled();
  });

  it('SPEC-0085 AC-7: unreachable banner, and kept data on a lost connection', async () => {
    setup({ statusFail: 'Unable to connect to the server: refused', failAfter: 0 });
    expect((await screen.findByTestId('k8s-error')).textContent).toBe('Cluster not reachable: Unable to connect to the server: refused');
    cleanup();
    useKubernetesStore.setState(useKubernetesStore.getInitialState(), true);

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    setup({ failAfter: 1 });
    await screen.findByText('coredns-1');
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    // the reason stays visible above the kept data (AC-7)
    expect((await screen.findByTestId('k8s-connection-lost')).textContent).toBe(
      'Cluster not reachable: Unable to connect to the server: refused — retrying…',
    );
    expect(screen.getByText('coredns-1')).toBeTruthy(); // last good data stays
  });

  it('SPEC-0085 AC-7: recovers on the next refresh when the first contexts call failed (review)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { k8s } = setup();
    k8s.contexts.mockResolvedValueOnce({ ok: false, code: 'unavailable', message: 'kubectl timed out' } as never);
    expect((await screen.findByTestId('k8s-error')).textContent).toBe('Cluster not reachable: kubectl timed out');
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(await screen.findByText('coredns-1')).toBeTruthy();
    expect(screen.queryByTestId('k8s-error')).toBeNull();
  });

  it('SPEC-0085 AC-8: refreshes the selected sub-tab every 5 s and stops on unmount', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { k8s } = setup();
    await screen.findByText('coredns-1');
    fireEvent.change(select('Namespace'), { target: { value: 'kube-system' } });
    fireEvent.click(tab('Deployments'));
    await screen.findByText('coredns');
    const before = k8s.list.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(k8s.list.mock.calls.length).toBe(before + 1));
    expect(k8s.list).toHaveBeenLastCalledWith('docker-desktop', 'deployments', 'kube-system');
    expect(select('Namespace').value).toBe('kube-system');
    expect(tab('Deployments').getAttribute('aria-pressed')).toBe('true');

    cleanup();
    const after = k8s.list.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(k8s.list.mock.calls.length).toBe(after);
  });
});
