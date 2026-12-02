import type { K8sContexts, K8sDeployment, K8sKind, K8sPod, K8sResult, K8sService, K8sStatus } from '../../shared/types/kubernetes';

/** kubectl's own per-request timeout; the execFile timeout is a backstop (AC-7). */
const REQUEST_TIMEOUT = '10s';
const EXEC_TIMEOUT_MS = 12_000;
const LOG_LINES = 200;
/** The context the view prefers when none was chosen: Docker Desktop's built-in cluster (AC-6). */
export const DEFAULT_CONTEXT = 'docker-desktop';

/** Kubernetes object names (RFC 1123 subdomain): namespaces, pods, containers. */
const NAME = /^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/;
/** kubeconfig context names are free-form, but never start with '-' and never contain spaces. */
const CONTEXT = /^[\w.@:/][\w.@:/-]*$/;
const KINDS: readonly K8sKind[] = ['pods', 'deployments', 'services'];

type ExecFile = (
  cmd: string,
  args: string[],
  opts: Record<string, unknown>,
  cb: (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void,
) => unknown;

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** A failed call, assignable to any `K8sResult<T>`. */
type Failure = { ok: false; code: NonNullable<K8sResult<never>["code"]>; message: string };

/**
 * Read-only access to a Kubernetes cluster through `kubectl` (SPEC-0085), built like `DockerService`:
 * the `execFile` is injected for tests, there is no shell, and every method resolves to a typed
 * `K8sResult` rather than throwing. Only read verbs run: `config get-contexts|current-context`,
 * `version`, `get`, `logs`.
 */
export class KubernetesService {
  constructor(
    private execFile: ExecFile,
    private kubectlPath: string = 'kubectl',
  ) {}

  /** The kubeconfig's contexts and the one to use: `preferred` if it exists, else docker-desktop, else the current one. */
  async contexts(preferred?: string): Promise<K8sResult<K8sContexts>> {
    const list = await this.run(['config', 'get-contexts', '-o', 'name']);
    if (!list.ok) return list;
    const contexts = list.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const cur = await this.run(['config', 'current-context']);
    const current = cur.ok ? cur.stdout.trim() : '';
    const selected =
      (preferred && contexts.includes(preferred) && preferred) ||
      (contexts.includes(DEFAULT_CONTEXT) && DEFAULT_CONTEXT) ||
      (current && contexts.includes(current) && current) ||
      contexts[0] ||
      '';
    return { ok: true, data: { contexts, current, selected } };
  }

  /** Server version and how many nodes report Ready (AC-1). */
  async status(context: string): Promise<K8sResult<K8sStatus>> {
    if (!CONTEXT.test(context)) return invalid('context');
    const version = await this.json(context, ['version', '-o', 'json']);
    if (!version.ok) return version;
    const nodes = await this.json(context, ['get', 'nodes', '-o', 'json']);
    if (!nodes.ok) return nodes;
    const list: Raw[] = nodes.data?.items ?? [];
    const ready = list.filter((n) => (n.status?.conditions ?? []).some((c: Raw) => c.type === 'Ready' && c.status === 'True')).length;
    return {
      ok: true,
      data: { context, serverVersion: String(version.data?.serverVersion?.gitVersion ?? ''), nodesReady: ready, nodesTotal: list.length },
    };
  }

  async namespaces(context: string): Promise<K8sResult<string[]>> {
    if (!CONTEXT.test(context)) return invalid('context');
    const res = await this.json(context, ['get', 'namespaces', '-o', 'json']);
    if (!res.ok) return res;
    return { ok: true, data: ((res.data?.items ?? []) as Raw[]).map((n) => String(n.metadata?.name ?? '')).filter(Boolean).sort() };
  }

  /** Pods, deployments or services, in every namespace (`namespace` '') or one (AC-1, AC-2, AC-4). */
  async list(context: string, kind: K8sKind, namespace: string): Promise<K8sResult<K8sPod[] | K8sDeployment[] | K8sService[]>> {
    if (!CONTEXT.test(context)) return invalid('context');
    if (!KINDS.includes(kind)) return invalid('kind');
    if (namespace && !NAME.test(namespace)) return invalid('namespace');
    const scope = namespace ? ['-n', namespace] : ['-A'];
    const res = await this.json(context, ['get', kind, ...scope, '-o', 'json']);
    if (!res.ok) return res;
    const raw: Raw[] = res.data?.items ?? [];
    const data = kind === 'pods' ? raw.map(toPod) : kind === 'deployments' ? raw.map(toDeployment) : raw.map(toService);
    return { ok: true, data };
  }

  /** The last 200 lines of a pod's (container's) log (AC-5). */
  async logs(context: string, namespace: string, pod: string, container?: string): Promise<K8sResult<string>> {
    if (!CONTEXT.test(context)) return invalid('context');
    if (!NAME.test(namespace) || !NAME.test(pod) || (container !== undefined && !NAME.test(container))) return invalid('name');
    const args = ['logs', '-n', namespace, pod, ...(container ? ['-c', container] : []), `--tail=${LOG_LINES}`];
    const res = await this.run(args, context);
    if (!res.ok) return res;
    return { ok: true, data: res.stdout };
  }

  private async json(context: string, args: string[]): Promise<{ ok: true; data: Raw } | Failure> {
    const res = await this.run(args, context);
    if (!res.ok) return res;
    try {
      return { ok: true, data: JSON.parse(res.stdout) as Raw };
    } catch {
      return { ok: false, code: 'parse_error', message: `Could not parse kubectl ${args.slice(0, 2).join(' ')} output.` };
    }
  }

  /** Runs kubectl, against `context` when given, with kubectl's request timeout. */
  private run(args: string[], context?: string): Promise<{ ok: true; stdout: string } | Failure> {
    const full = context ? ['--context', context, `--request-timeout=${REQUEST_TIMEOUT}`, ...args] : args;
    return new Promise((resolve) => {
      this.execFile(this.kubectlPath, full, { timeout: EXEC_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
        if (err) {
          const message =
            err.code === 'ENOENT'
              ? 'kubectl not found on PATH.'
              : (stderr ?? '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) || err.message;
          console.warn(`[k8s] ${args.slice(0, 2).join(' ')} failed: ${message}`);
          resolve({ ok: false, code: 'unavailable', message });
          return;
        }
        resolve({ ok: true, stdout: stdout ?? '' });
      });
    });
  }
}

function invalid(what: string): Failure {
  return { ok: false, code: 'invalid', message: `Invalid ${what}.` };
}

/** STATUS as kubectl prints it: the first container's waiting or terminated reason, else the pod phase. */
function toPod(p: Raw): K8sPod {
  const statuses: Raw[] = p.status?.containerStatuses ?? [];
  const phase = String(p.status?.phase ?? 'Unknown');
  // As kubectl: a pod being deleted is Terminating; else an init container that is stuck
  // (Init:<reason>); else a container's waiting/terminated reason; else the pod's own reason
  // (e.g. Evicted); else the phase.
  const initReason = ((p.status?.initContainerStatuses ?? []) as Raw[])
    .map((s) => s.state?.waiting?.reason ?? (s.state?.terminated?.exitCode ? s.state.terminated.reason ?? 'Error' : undefined))
    .find((r) => r && r !== 'PodInitializing') as string | undefined;
  const containerReason = statuses
    .map((s) => s.state?.waiting?.reason ?? s.state?.terminated?.reason)
    .find((r) => r && !(initReason && r === 'PodInitializing')) as string | undefined;
  const reason: string | undefined = p.metadata?.deletionTimestamp
    ? 'Terminating'
    : initReason
      ? `Init:${initReason}`
      : containerReason ?? (p.status?.reason as string | undefined);
  const containers: string[] = (p.spec?.containers ?? []).map((c: Raw) => String(c.name));
  const ready = statuses.filter((s) => s.ready).length;
  return {
    name: String(p.metadata?.name ?? ''),
    namespace: String(p.metadata?.namespace ?? ''),
    status: reason ?? phase,
    ready: `${ready}/${containers.length}`,
    restarts: statuses.reduce((n, s) => n + (Number(s.restartCount) || 0), 0),
    created: String(p.metadata?.creationTimestamp ?? ''),
    node: String(p.spec?.nodeName ?? ''),
    containers,
    healthy: phase === 'Succeeded' || (phase === 'Running' && !reason && ready === containers.length),
  };
}

function toDeployment(d: Raw): K8sDeployment {
  return {
    name: String(d.metadata?.name ?? ''),
    namespace: String(d.metadata?.namespace ?? ''),
    ready: `${d.status?.readyReplicas ?? 0}/${d.spec?.replicas ?? 0}`,
    upToDate: Number(d.status?.updatedReplicas ?? 0),
    available: Number(d.status?.availableReplicas ?? 0),
    created: String(d.metadata?.creationTimestamp ?? ''),
  };
}

function toService(s: Raw): K8sService {
  const ports: Raw[] = s.spec?.ports ?? [];
  return {
    name: String(s.metadata?.name ?? ''),
    namespace: String(s.metadata?.namespace ?? ''),
    type: String(s.spec?.type ?? ''),
    clusterIP: String(s.spec?.clusterIP ?? ''),
    ports: ports.map((p) => (p.nodePort ? `${p.port}:${p.nodePort}/${p.protocol}` : `${p.port}/${p.protocol}`)).join(','),
  };
}
