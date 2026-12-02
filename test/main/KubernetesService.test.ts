// KubernetesService runs kubectl read-only and maps its JSON like kubectl's own columns (SPEC-0085).
import { describe, expect, it, vi } from 'vitest';
import { KubernetesService } from '../../src/main/services/KubernetesService';

type Cb = (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void;

/** A fake kubectl: `responses` maps the command after the global flags (e.g. `get pods -A -o json`) to stdout or an error. */
function fakeKubectl(responses: Record<string, string | { error: string; code?: string; stderr?: string }>) {
  const calls: string[][] = [];
  const execFile = vi.fn((_cmd: string, args: string[], _opts: unknown, cb: Cb) => {
    calls.push(args);
    const rest = [...args];
    if (rest[0] === '--context') rest.splice(0, 2);
    if (rest[0]?.startsWith('--request-timeout')) rest.shift();
    const key = rest.join(' ');
    const r = responses[key];
    if (r === undefined) return cb(Object.assign(new Error(`unexpected kubectl ${key}`), { code: 1 }) as never, '', `unexpected ${key}`);
    if (typeof r === 'string') return cb(null, r, '');
    return cb(Object.assign(new Error(r.error), { code: r.code ?? 1 }) as never, '', r.stderr ?? r.error);
  });
  return { svc: new KubernetesService(execFile as never), calls, execFile };
}

const pod = (o: {
  name: string; ns?: string; phase?: string; node?: string; created?: string;
  containers?: { name: string; ready?: boolean; restarts?: number; waiting?: string; terminated?: string }[];
}) => ({
  metadata: { name: o.name, namespace: o.ns ?? 'default', creationTimestamp: o.created ?? '2026-12-01T06:58:15Z' },
  spec: { nodeName: o.node ?? 'desktop-control-plane', containers: (o.containers ?? [{ name: 'main' }]).map((c) => ({ name: c.name })) },
  status: {
    phase: o.phase ?? 'Running',
    containerStatuses: (o.containers ?? [{ name: 'main', ready: true }]).map((c) => ({
      name: c.name,
      ready: c.ready ?? true,
      restartCount: c.restarts ?? 0,
      state: c.waiting ? { waiting: { reason: c.waiting } } : c.terminated ? { terminated: { reason: c.terminated } } : { running: {} },
    })),
  },
});
const items = (...list: unknown[]) => JSON.stringify({ items: list });

describe('KubernetesService: contexts and status (SPEC-0085)', () => {
  it('selects the saved context, else docker-desktop, else the current one (SPEC-0085 AC-6)', async () => {
    const both = { 'config get-contexts -o name': 'k3d-dev\ndocker-desktop\n', 'config current-context': 'k3d-dev\n' };
    expect((await fakeKubectl(both).svc.contexts('k3d-dev')).data).toEqual({ contexts: ['k3d-dev', 'docker-desktop'], current: 'k3d-dev', selected: 'k3d-dev' });
    expect((await fakeKubectl(both).svc.contexts()).data?.selected).toBe('docker-desktop');
    // a saved context that no longer exists is ignored
    expect((await fakeKubectl(both).svc.contexts('gone')).data?.selected).toBe('docker-desktop');
    const k3dOnly = { 'config get-contexts -o name': 'k3d-a\nk3d-b\n', 'config current-context': 'k3d-b\n' };
    expect((await fakeKubectl(k3dOnly).svc.contexts()).data?.selected).toBe('k3d-b');
    const noCurrent = { 'config get-contexts -o name': 'k3d-a\n', 'config current-context': { error: 'current-context is not set' } };
    expect((await fakeKubectl(noCurrent).svc.contexts()).data).toEqual({ contexts: ['k3d-a'], current: '', selected: 'k3d-a' });
  });

  it('status reports the server version and ready nodes (SPEC-0085 AC-1)', async () => {
    const { svc, calls } = fakeKubectl({
      'version -o json': JSON.stringify({ clientVersion: {}, serverVersion: { gitVersion: 'v1.36.1' } }),
      'get nodes -o json': items(
        { metadata: { name: 'n1' }, status: { conditions: [{ type: 'Ready', status: 'True' }] } },
        { metadata: { name: 'n2' }, status: { conditions: [{ type: 'Ready', status: 'False' }] } },
      ),
    });
    expect(await svc.status('docker-desktop')).toEqual({ ok: true, data: { context: 'docker-desktop', serverVersion: 'v1.36.1', nodesReady: 1, nodesTotal: 2 } });
    for (const args of calls) expect(args.slice(0, 3)).toEqual(['--context', 'docker-desktop', '--request-timeout=10s']);
  });

  it('reports kubectl missing or the cluster unreachable (SPEC-0085 AC-7)', async () => {
    const missing = fakeKubectl({ 'version -o json': { error: 'spawn kubectl ENOENT', code: 'ENOENT' } });
    expect(await missing.svc.status('docker-desktop')).toEqual({ ok: false, code: 'unavailable', message: 'kubectl not found on PATH.' });
    const down = fakeKubectl({
      'version -o json': { error: 'exit 1', stderr: 'Unable to connect to the server: dial tcp 127.0.0.1:6443: connectex: refused\nmore detail' },
    });
    expect(await down.svc.status('docker-desktop')).toEqual({
      ok: false, code: 'unavailable', message: 'Unable to connect to the server: dial tcp 127.0.0.1:6443: connectex: refused',
    });
    const garbage = fakeKubectl({ 'get namespaces -o json': 'not json' });
    expect((await garbage.svc.namespaces('docker-desktop')).code).toBe('parse_error');
  });

  it('rejects names that are not Kubernetes names (SPEC-0085 AC-7)', async () => {
    const { svc, execFile } = fakeKubectl({});
    expect((await svc.list('docker-desktop', 'pods', 'kube-system; rm -rf /')).code).toBe('invalid');
    expect((await svc.logs('docker-desktop', 'default', '--all', undefined)).code).toBe('invalid');
    expect((await svc.status('bad context!')).code).toBe('invalid');
    expect((await svc.list('docker-desktop', 'secrets' as never, '')).code).toBe('invalid');
    expect(execFile).not.toHaveBeenCalled();
  });
});

describe('KubernetesService: namespaces and lists (SPEC-0085)', () => {
  it('lists namespaces sorted', async () => {
    const { svc } = fakeKubectl({ 'get namespaces -o json': items({ metadata: { name: 'kube-system' } }, { metadata: { name: 'default' } }) });
    expect((await svc.namespaces('docker-desktop')).data).toEqual(['default', 'kube-system']);
  });

  it('lists pods across all namespaces with ready, restarts, age and node (SPEC-0085 AC-1)', async () => {
    const { svc, calls } = fakeKubectl({
      'get pods -A -o json': items(
        pod({ name: 'coredns-1', ns: 'kube-system', containers: [{ name: 'coredns', ready: true }] }),
        pod({ name: 'web', ns: 'default', containers: [{ name: 'app', ready: true, restarts: 2 }, { name: 'sidecar', ready: false, restarts: 1 }] }),
      ),
    });
    const res = await svc.list('docker-desktop', 'pods', '');
    expect(calls[0].slice(3)).toEqual(['get', 'pods', '-A', '-o', 'json']);
    expect(res.data).toEqual([
      { name: 'coredns-1', namespace: 'kube-system', status: 'Running', ready: '1/1', restarts: 0, created: '2026-12-01T06:58:15Z', node: 'desktop-control-plane', containers: ['coredns'], healthy: true },
      { name: 'web', namespace: 'default', status: 'Running', ready: '1/2', restarts: 3, created: '2026-12-01T06:58:15Z', node: 'desktop-control-plane', containers: ['app', 'sidecar'], healthy: false },
    ]);
  });

  it('lists one namespace with -n (SPEC-0085 AC-2)', async () => {
    const { svc, calls } = fakeKubectl({ 'get pods -n kube-system -o json': items(pod({ name: 'etcd', ns: 'kube-system' })) });
    expect((await svc.list('docker-desktop', 'pods', 'kube-system')).data?.map((p) => (p as { name: string }).name)).toEqual(['etcd']);
    expect(calls[0].slice(3)).toEqual(['get', 'pods', '-n', 'kube-system', '-o', 'json']);
  });

  it('derives the status like kubectl and marks unhealthy pods (SPEC-0085 AC-3)', async () => {
    const { svc } = fakeKubectl({
      'get pods -A -o json': items(
        pod({ name: 'crash', containers: [{ name: 'c', ready: false, restarts: 7, waiting: 'CrashLoopBackOff' }] }),
        pod({ name: 'pending', phase: 'Pending', containers: [{ name: 'c', ready: false, waiting: 'ContainerCreating' }] }),
        pod({ name: 'oom', containers: [{ name: 'c', ready: false, terminated: 'OOMKilled' }] }),
        pod({ name: 'done', phase: 'Succeeded', containers: [{ name: 'c', ready: false, terminated: 'Completed' }] }),
        pod({ name: 'ok' }),
      ),
    });
    const pods = (await svc.list('docker-desktop', 'pods', '')).data as { name: string; status: string; healthy: boolean }[];
    expect(pods.map((p) => [p.name, p.status, p.healthy])).toEqual([
      ['crash', 'CrashLoopBackOff', false],
      ['pending', 'ContainerCreating', false],
      ['oom', 'OOMKilled', false],
      ['done', 'Completed', true],
      ['ok', 'Running', true],
    ]);
  });

  it('shows Terminating, pod-level reasons and init states as kubectl does (SPEC-0085 AC-3, review)', async () => {
    const terminating = { ...pod({ name: 'going' }), metadata: { ...pod({ name: 'going' }).metadata, deletionTimestamp: '2026-12-01T07:00:00Z' } };
    const evicted = { ...pod({ name: 'evicted', phase: 'Failed', containers: [] }), status: { phase: 'Failed', reason: 'Evicted', containerStatuses: [] } };
    const init = {
      ...pod({ name: 'starting', phase: 'Pending', containers: [{ name: 'c', ready: false }] }),
      status: {
        phase: 'Pending',
        initContainerStatuses: [{ name: 'migrate', ready: false, restartCount: 2, state: { waiting: { reason: 'CrashLoopBackOff' } } }],
        containerStatuses: [{ name: 'c', ready: false, restartCount: 0, state: { waiting: { reason: 'PodInitializing' } } }],
      },
    };
    const { svc } = fakeKubectl({ 'get pods -A -o json': items(terminating, evicted, init) });
    const pods = (await svc.list('docker-desktop', 'pods', '')).data as { name: string; status: string; healthy: boolean }[];
    expect(pods.map((p) => [p.name, p.status, p.healthy])).toEqual([
      ['going', 'Terminating', false],
      ['evicted', 'Evicted', false],
      ['starting', 'Init:CrashLoopBackOff', false],
    ]);
  });

  it('maps deployments and services like kubectl (SPEC-0085 AC-4)', async () => {
    const { svc } = fakeKubectl({
      'get deployments -A -o json': items({
        metadata: { name: 'coredns', namespace: 'kube-system', creationTimestamp: '2026-12-01T06:58:15Z' },
        spec: { replicas: 2 },
        status: { readyReplicas: 2, updatedReplicas: 2, availableReplicas: 2 },
      }, {
        metadata: { name: 'scaled-down', namespace: 'default', creationTimestamp: '2026-12-01T06:58:15Z' },
        spec: { replicas: 0 },
        status: {},
      }),
      'get services -A -o json': items(
        { metadata: { name: 'kube-dns', namespace: 'kube-system' }, spec: { type: 'ClusterIP', clusterIP: '10.96.0.10', ports: [{ port: 53, protocol: 'UDP' }, { port: 53, protocol: 'TCP' }, { port: 9153, protocol: 'TCP' }] } },
        { metadata: { name: 'web', namespace: 'default' }, spec: { type: 'NodePort', clusterIP: '10.96.1.2', ports: [{ port: 80, nodePort: 30080, protocol: 'TCP' }] } },
        { metadata: { name: 'headless', namespace: 'default' }, spec: { type: 'ClusterIP', clusterIP: 'None' } },
      ),
    });
    expect((await svc.list('docker-desktop', 'deployments', '')).data).toEqual([
      { name: 'coredns', namespace: 'kube-system', ready: '2/2', upToDate: 2, available: 2, created: '2026-12-01T06:58:15Z' },
      { name: 'scaled-down', namespace: 'default', ready: '0/0', upToDate: 0, available: 0, created: '2026-12-01T06:58:15Z' },
    ]);
    expect((await svc.list('docker-desktop', 'services', '')).data).toEqual([
      { name: 'kube-dns', namespace: 'kube-system', type: 'ClusterIP', clusterIP: '10.96.0.10', ports: '53/UDP,53/TCP,9153/TCP' },
      { name: 'web', namespace: 'default', type: 'NodePort', clusterIP: '10.96.1.2', ports: '80:30080/TCP' },
      { name: 'headless', namespace: 'default', type: 'ClusterIP', clusterIP: 'None', ports: '' },
    ]);
  });
});

describe('KubernetesService: logs (SPEC-0085)', () => {
  it('fetches the last 200 log lines of a pod container (SPEC-0085 AC-5)', async () => {
    const { svc, calls } = fakeKubectl({
      'logs -n kube-system coredns-1 --tail=200': 'line 1\nline 2\n',
      'logs -n default web -c sidecar --tail=200': 'sidecar log\n',
      'logs -n default gone --tail=200': { error: 'exit 1', stderr: 'Error from server (NotFound): pods "gone" not found' },
    });
    expect(await svc.logs('docker-desktop', 'kube-system', 'coredns-1')).toEqual({ ok: true, data: 'line 1\nline 2\n' });
    expect(await svc.logs('docker-desktop', 'default', 'web', 'sidecar')).toEqual({ ok: true, data: 'sidecar log\n' });
    expect(await svc.logs('docker-desktop', 'default', 'gone')).toEqual({ ok: false, code: 'unavailable', message: 'Error from server (NotFound): pods "gone" not found' });
    expect(calls[0].slice(0, 3)).toEqual(['--context', 'docker-desktop', '--request-timeout=10s']);
  });
});
