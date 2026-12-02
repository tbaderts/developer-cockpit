/**
 * Shared Kubernetes types (SPEC-0085). The renderer calls `window.cockpit.k8s.*` over IPC; the main
 * process runs `kubectl` and returns these shapes. The view is read-only.
 */

/** The resource kinds the view lists. */
export type K8sKind = 'pods' | 'deployments' | 'services';

/** Every `k8s:*` call resolves to this: `ok: false` with `code` and `message` instead of throwing. */
export interface K8sResult<T> {
  ok: boolean;
  /** disabled: Kubernetes is off in Settings; unavailable: kubectl missing or cluster unreachable. */
  code?: 'disabled' | 'unavailable' | 'invalid' | 'parse_error';
  message?: string;
  data?: T;
}

/** The kubeconfig's contexts, its current one, and the one the view uses. */
export interface K8sContexts {
  contexts: string[];
  current: string;
  selected: string;
}

export interface K8sStatus {
  context: string;
  /** e.g. `v1.36.1` */
  serverVersion: string;
  nodesReady: number;
  nodesTotal: number;
}

export interface K8sPod {
  name: string;
  namespace: string;
  /** As kubectl's STATUS column: a waiting/terminated reason (CrashLoopBackOff, …) or the phase. */
  status: string;
  /** Ready containers / containers, e.g. `1/1`. */
  ready: string;
  restarts: number;
  /** RFC 3339 creation time. */
  created: string;
  node: string;
  containers: string[];
  /** Running with every container ready, or Succeeded. */
  healthy: boolean;
}

export interface K8sDeployment {
  name: string;
  namespace: string;
  /** Ready replicas / desired replicas, e.g. `2/2`. */
  ready: string;
  upToDate: number;
  available: number;
  created: string;
}

export interface K8sService {
  name: string;
  namespace: string;
  type: string;
  clusterIP: string;
  /** As kubectl prints them: `53/UDP,53/TCP`, `80:30080/TCP` for a node port. */
  ports: string;
}

export type K8sItems = { pods: K8sPod[]; deployments: K8sDeployment[]; services: K8sService[] };
