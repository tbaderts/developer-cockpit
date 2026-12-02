import React, { useEffect } from 'react';
import { Ship, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useKubernetesStore } from '@/stores/kubernetes';
import { formatK8sAge } from '@/lib/k8sAge';
import { cn } from '@/lib/utils';
import type { K8sDeployment, K8sKind, K8sPod, K8sService } from '@shared/types/kubernetes';

const REFRESH_MS = 5000;
const KINDS: { id: K8sKind; label: string }[] = [
  { id: 'pods', label: 'Pods' },
  { id: 'deployments', label: 'Deployments' },
  { id: 'services', label: 'Services' },
];

const selectClass = 'rounded-md border border-border bg-background px-2 py-1 text-sm';
const th = 'px-3 py-2';
const td = 'px-3 py-2';

/**
 * Read-only view of a Kubernetes cluster (SPEC-0085): a kubeconfig context (Docker Desktop's
 * `docker-desktop` by default), its namespaces, pods, deployments and services, and pod logs.
 */
export function KubernetesView() {
  const s = useKubernetesStore();
  const { init, refresh, setDisabled } = s;

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let active = true;
    void window.cockpit.config.load().then((config) => {
      if (!active) return;
      if (!config.infrastructure?.kubernetesEnabled) {
        setDisabled(true);
        return;
      }
      setDisabled(false);
      void init();
      interval = setInterval(() => void refresh(), REFRESH_MS);
    });
    return () => {
      active = false;
      if (interval) clearInterval(interval);
    };
  }, [init, refresh, setDisabled]);

  if (s.disabled) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-muted-foreground">
        <Ship className="h-16 w-16 opacity-30" />
        <p className="text-sm">Kubernetes is disabled. Enable it in Settings → Infrastructure.</p>
      </div>
    );
  }

  const items = s.items[s.kind];

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Kubernetes</h1>
        <p className="mt-1 text-sm text-muted-foreground">Local cluster, read-only · auto-refreshes</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Context" className={selectClass} value={s.context} onChange={(e) => void s.setContext(e.target.value)}>
          {s.contexts.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {s.status && (
          <span className="text-sm text-muted-foreground" data-testid="k8s-cluster-summary">
            {`${s.status.serverVersion} · ${s.status.nodesReady}/${s.status.nodesTotal} nodes ready`}
          </span>
        )}
        <select aria-label="Namespace" className={cn(selectClass, 'ml-auto')} value={s.namespace} onChange={(e) => void s.setNamespace(e.target.value)}>
          <option value="">All namespaces</option>
          {s.namespaces.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <div role="group" aria-label="Resource kind" className="flex gap-1">
        {KINDS.map(({ id, label }) => (
          <Button key={id} size="sm" variant={s.kind === id ? 'secondary' : 'ghost'} aria-pressed={s.kind === id} onClick={() => void s.setKind(id)}>
            {label}
          </Button>
        ))}
      </div>

      {s.connectionLost && (
        <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300" data-testid="k8s-connection-lost">
          <Ship className="h-3 w-3" />
          {`Cluster not reachable: ${s.error ?? 'unknown error'} — retrying…`}
        </div>
      )}

      {!s.connectionLost && s.error && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" data-testid="k8s-error">
          {`Cluster not reachable: ${s.error}`}
        </div>
      )}

      {!s.error && !items && <p className="text-sm text-muted-foreground">Loading…</p>}

      {items && (
        <div className="overflow-x-auto rounded-md border border-border">
          {s.kind === 'pods' && <PodsTable pods={items as K8sPod[]} onLogs={(p) => void s.showLogs(p)} />}
          {s.kind === 'deployments' && <DeploymentsTable deployments={items as K8sDeployment[]} />}
          {s.kind === 'services' && <ServicesTable services={items as K8sService[]} />}
        </div>
      )}

      {s.logPod && <LogPanel />}
    </div>
  );
}

function Head({ cols }: { cols: string[] }) {
  return (
    <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
      <tr>
        {cols.map((c) => (
          <th key={c} className={th}>
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Empty({ cols }: { cols: number }) {
  return (
    <tr>
      <td colSpan={cols} className="px-3 py-4 text-center text-sm text-muted-foreground">
        Nothing here
      </td>
    </tr>
  );
}

const rowClass = 'border-b border-border last:border-0 hover:bg-muted/20';

function PodsTable({ pods, onLogs }: { pods: K8sPod[]; onLogs: (pod: K8sPod) => void }) {
  return (
    <table className="w-full text-left text-sm">
      <Head cols={['Name', 'Namespace', 'Status', 'Ready', 'Restarts', 'Age', 'Node']} />
      <tbody>
        {pods.length === 0 && <Empty cols={7} />}
        {pods.map((p) => {
          const key = `${p.namespace}-${p.name}`;
          return (
            <tr key={key} className={rowClass}>
              <td className={td}>
                <button className="font-medium underline decoration-dotted underline-offset-2 hover:decoration-solid" onClick={() => onLogs(p)}>
                  {p.name}
                </button>
              </td>
              <td className={cn(td, 'text-muted-foreground')}>{p.namespace}</td>
              <td className={td}>
                {p.healthy ? (
                  p.status
                ) : (
                  <span className="font-medium text-red-600 dark:text-red-400" data-testid={`k8s-unhealthy-${key}`}>
                    {p.status}
                  </span>
                )}
              </td>
              <td className={td}>{p.ready}</td>
              <td className={td}>
                {p.restarts > 0 ? (
                  <span className="font-medium text-amber-600 dark:text-amber-400" data-testid={`k8s-restarts-${key}`}>
                    {p.restarts}
                  </span>
                ) : (
                  p.restarts
                )}
              </td>
              <td className={cn(td, 'text-xs text-muted-foreground')}>{formatK8sAge(p.created)}</td>
              <td className={cn(td, 'text-xs text-muted-foreground')}>{p.node}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function DeploymentsTable({ deployments }: { deployments: K8sDeployment[] }) {
  return (
    <table className="w-full text-left text-sm">
      <Head cols={['Name', 'Namespace', 'Ready', 'Up-to-date', 'Available', 'Age']} />
      <tbody>
        {deployments.length === 0 && <Empty cols={6} />}
        {deployments.map((d) => (
          <tr key={`${d.namespace}-${d.name}`} className={rowClass}>
            <td className={cn(td, 'font-medium')}>{d.name}</td>
            <td className={cn(td, 'text-muted-foreground')}>{d.namespace}</td>
            <td className={td}>{d.ready}</td>
            <td className={td}>{d.upToDate}</td>
            <td className={td}>{d.available}</td>
            <td className={cn(td, 'text-xs text-muted-foreground')}>{formatK8sAge(d.created)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ServicesTable({ services }: { services: K8sService[] }) {
  return (
    <table className="w-full text-left text-sm">
      <Head cols={['Name', 'Namespace', 'Type', 'Cluster IP', 'Ports']} />
      <tbody>
        {services.length === 0 && <Empty cols={5} />}
        {services.map((v) => (
          <tr key={`${v.namespace}-${v.name}`} className={rowClass}>
            <td className={cn(td, 'font-medium')}>{v.name}</td>
            <td className={cn(td, 'text-muted-foreground')}>{v.namespace}</td>
            <td className={td}>{v.type}</td>
            <td className={cn(td, 'font-mono text-xs')}>{v.clusterIP}</td>
            <td className={cn(td, 'font-mono text-xs')}>{v.ports}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The last 200 lines of the chosen pod's log, with a container choice for multi-container pods (AC-5). */
function LogPanel() {
  const { logPod, logContainer, logText, logError, showLogs, clearLogs } = useKubernetesStore();
  if (!logPod) return null;
  return (
    <div className="rounded-md border border-border" data-testid="k8s-log-panel">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-sm">
        <span className="font-medium">
          {logPod.namespace}/{logPod.name}
        </span>
        {logPod.containers.length > 1 && (
          <select aria-label="Container" className={selectClass} value={logContainer ?? ''} onChange={(e) => void showLogs(logPod, e.target.value)}>
            {logPod.containers.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
        <span className="text-xs text-muted-foreground">last 200 lines</span>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={clearLogs} aria-label="Close logs">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="max-h-96 overflow-auto p-3">
        {logError ? (
          <p className="text-xs text-red-600 dark:text-red-400">{logError}</p>
        ) : logText === null ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : (
          <pre className="whitespace-pre-wrap break-all font-mono text-xs">{logText || '(empty)'}</pre>
        )}
      </div>
    </div>
  );
}
