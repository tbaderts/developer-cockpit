import * as path from 'path';
import type { EventSink, FileChangePayload } from '../../shared/types/events';

export interface KbLiveRefreshDeps {
  /** The knowledge base folders in use now; asked per change, so a workspace switch needs no rewiring. */
  roots: () => string[];
  /** Rescans every scanned copy of the knowledge base. */
  rescan: () => Promise<void>;
  events: EventSink;
  debounceMs?: number;
}

/**
 * Keeps the scanned knowledge base in step with the disk: a changed Markdown file or folder under a
 * root becomes one rescan and then one `kb:changed` per burst, such as a commit that touches many pages.
 * Returns the listener for `WatcherService.onPath`.
 */
export function kbLiveRefresh(deps: KbLiveRefreshDeps): (filePath: string, kind: FileChangePayload['kind']) => void {
  let timer: NodeJS.Timeout | null = null;

  const refresh = async () => {
    try {
      await deps.rescan();
      deps.events.broadcast({ type: 'kb:changed', timestamp: Date.now(), payload: {} });
    } catch (err) {
      console.warn(`[kb] rescan failed: ${(err as Error).message}`);
    }
  };

  return (filePath, kind) => {
    const isFolder = kind === 'addDir' || kind === 'unlinkDir';
    if (!isFolder && !/\.mdx?$/.test(filePath)) return;
    const abs = path.resolve(filePath);
    if (!deps.roots().some((root) => abs === path.resolve(root) || abs.startsWith(path.resolve(root) + path.sep))) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void refresh();
    }, deps.debounceMs ?? 300);
  };
}
