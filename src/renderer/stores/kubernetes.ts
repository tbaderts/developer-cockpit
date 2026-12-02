import { create } from 'zustand';
import type { K8sItems, K8sKind, K8sPod, K8sResult, K8sStatus } from '@shared/types/kubernetes';
import { useConfigStore } from './config';

/**
 * State of the read-only Kubernetes view (SPEC-0085). `refresh()` runs every few seconds while the
 * view is open; it refetches the status and the selected kind only, and skips a tick while the
 * previous one is still running.
 */
interface KubernetesState {
  disabled: boolean;
  contexts: string[];
  context: string;
  namespaces: string[];
  /** '' = all namespaces. */
  namespace: string;
  kind: K8sKind;
  status: K8sStatus | null;
  items: Partial<K8sItems>;
  /** Shown while there is no data to keep (e.g. cluster unreachable at start). */
  error: string | null;
  /** The last refresh failed, but earlier data is still shown. */
  connectionLost: boolean;
  busy: boolean;
  logPod: K8sPod | null;
  logContainer: string | null;
  logText: string | null;
  logError: string | null;

  setDisabled: (disabled: boolean) => void;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  setNamespace: (namespace: string) => Promise<void>;
  setKind: (kind: K8sKind) => Promise<void>;
  setContext: (context: string) => Promise<void>;
  showLogs: (pod: K8sPod, container?: string) => Promise<void>;
  clearLogs: () => void;
}

const k8s = () => window.cockpit.k8s;

export const useKubernetesStore = create<KubernetesState>((set, get) => {
  /** Applies a failed result: the reason is always kept; earlier data stays (connection lost) when there is some. */
  const failed = (res: K8sResult<unknown>) => {
    if (res.code === 'disabled') return set({ disabled: true });
    const hasData = get().status !== null || Object.keys(get().items).length > 0;
    set({ error: res.message ?? 'Unknown error', connectionLost: hasData });
  };

  /** Status and the selected kind's list for the current context and namespace. */
  const load = async (withNamespaces: boolean) => {
    const { context, kind, namespace } = get();
    const [status, list, namespaces] = await Promise.all([
      k8s().status(context),
      k8s().list(context, kind, namespace),
      withNamespaces ? k8s().namespaces(context) : Promise.resolve(null),
    ]);
    // A context or selection change while this was in flight makes the answer stale.
    if (get().context !== context || get().kind !== kind || get().namespace !== namespace) return;
    if (!status.ok) return failed(status);
    if (!list.ok) return failed(list);
    set({
      status: status.data ?? null,
      items: { ...get().items, [kind]: list.data ?? [] },
      error: null,
      connectionLost: false,
      ...(namespaces?.ok ? { namespaces: namespaces.data ?? [] } : {}),
    });
  };

  return {
    disabled: false,
    contexts: [],
    context: '',
    namespaces: [],
    namespace: '',
    kind: 'pods',
    status: null,
    items: {},
    error: null,
    connectionLost: false,
    busy: false,
    logPod: null,
    logContainer: null,
    logText: null,
    logError: null,

    setDisabled: (disabled) => set({ disabled }),

    init: async () => {
      const res = await k8s().contexts();
      if (!res.ok || !res.data) return failed(res);
      if (!res.data.selected) return set({ error: 'No kubeconfig context found.' });
      set({ contexts: res.data.contexts, context: res.data.selected, status: null, items: {}, error: null, connectionLost: false });
      await load(true);
    },

    refresh: async () => {
      if (get().busy) return;
      set({ busy: true });
      try {
        // Without a context the start failed (e.g. kubectl timed out): try the start again.
        if (!get().context) await get().init();
        else await load(false);
      } finally {
        set({ busy: false });
      }
    },

    setNamespace: async (namespace) => {
      set({ namespace });
      await load(false);
    },

    setKind: async (kind) => {
      set({ kind });
      await load(false);
    },

    setContext: async (context) => {
      set({ context, namespace: '', status: null, items: {}, namespaces: [], error: null, connectionLost: false, logPod: null, logContainer: null, logText: null, logError: null });
      // Remember the choice in the personal settings (AC-6), on top of the saved config. A failed save
      // must not leave the view empty: the cluster is loaded either way.
      try {
        const saved = await window.cockpit.config.load();
        await useConfigStore.getState().saveConfig({ ...saved, infrastructure: { ...saved.infrastructure, kubernetesContext: context } });
      } catch (err) {
        console.warn(`[k8s] could not save the context choice: ${err instanceof Error ? err.message : String(err)}`);
      }
      await load(true);
    },

    showLogs: async (pod, container) => {
      const chosen = container ?? pod.containers[0];
      set({ logPod: pod, logContainer: chosen ?? null, logText: null, logError: null });
      const res = await k8s().logs(get().context, pod.namespace, pod.name, chosen);
      if (get().logPod !== pod || get().logContainer !== (chosen ?? null)) return;
      if (res.ok) set({ logText: res.data ?? '' });
      else set({ logError: res.message ?? 'Could not read the log.' });
    },

    clearLogs: () => set({ logPod: null, logContainer: null, logText: null, logError: null }),
  };
});
