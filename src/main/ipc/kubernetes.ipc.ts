import * as cp from 'child_process';
import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { KubernetesService } from '../services/KubernetesService';
import type { K8sKind, K8sResult } from '../../shared/types/kubernetes';

export interface KubernetesIpcDeps {
  configService: ConfigService;
  /** The `kubectl` CLI path. Defaults to `kubectl` (found on PATH). */
  kubectlPath?: string;
  /** Test seam: a fake execFile. Production omits this (uses `child_process.execFile`). */
  execFile?: unknown;
}

const DISABLED: K8sResult<never> = { ok: false, code: 'disabled', message: 'Kubernetes is disabled in Settings.' };
const INVALID: K8sResult<never> = { ok: false, code: 'invalid', message: 'Invalid arguments.' };

const str = (v: unknown): v is string => typeof v === 'string';

/**
 * IPC for the read-only Kubernetes view (SPEC-0085): contexts, cluster status, namespaces, resource
 * lists and pod logs. Every channel resolves (never rejects); with "Kubernetes Enabled" off it
 * returns `disabled` without running kubectl (AC-7).
 */
export function registerKubernetesIpc(ipcMain: TrustedIpc, deps: KubernetesIpcDeps): void {
  const service = new KubernetesService((deps.execFile ?? cp.execFile) as never, deps.kubectlPath ?? 'kubectl');
  const enabled = () => deps.configService.getConfig().infrastructure.kubernetesEnabled;

  ipcMain.handle('k8s:contexts', async () => {
    if (!enabled()) return DISABLED;
    return service.contexts(deps.configService.getConfig().infrastructure.kubernetesContext);
  });

  ipcMain.handle('k8s:status', async (_e, context: unknown) => {
    if (!enabled()) return DISABLED;
    return str(context) ? service.status(context) : INVALID;
  });

  ipcMain.handle('k8s:namespaces', async (_e, context: unknown) => {
    if (!enabled()) return DISABLED;
    return str(context) ? service.namespaces(context) : INVALID;
  });

  ipcMain.handle('k8s:list', async (_e, context: unknown, kind: unknown, namespace: unknown) => {
    if (!enabled()) return DISABLED;
    return str(context) && str(kind) && str(namespace) ? service.list(context, kind as K8sKind, namespace) : INVALID;
  });

  ipcMain.handle('k8s:logs', async (_e, context: unknown, namespace: unknown, pod: unknown, container?: unknown) => {
    if (!enabled()) return DISABLED;
    if (!str(context) || !str(namespace) || !str(pod) || (container !== undefined && !str(container))) return INVALID;
    return service.logs(context, namespace, pod, container);
  });
}
