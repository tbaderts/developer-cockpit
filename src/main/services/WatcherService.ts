import { watch, type FSWatcher } from 'chokidar';
import * as path from 'path';
import type { WebSocketServer } from '../websocket/server';
import type { FileChangePayload, SpecTicketsChangedPayload } from '../../shared/types/events';
import { TicketFoldersWatcher, isTicketPath, type WatchDeps } from './TicketFoldersWatcher';

/**
 * Logs of a verify run hold no ticket state, and one that is written all the time would postpone the
 * debounced ticket event for as long as the command runs (DC-0012). The Spec Tickets view reads them.
 */
const VERIFY_LOG = /[\\/]evidence[\\/][^\\/]+\.log$/;

export class WatcherService {
  private watcher: FSWatcher | null = null;
  private ticketFolders: TicketFoldersWatcher | null = null;
  private debounceTimers = new Map<string, NodeJS.Timeout>();
  private specTicketsTimer: NodeJS.Timeout | null = null;
  private readonly debounceMs = 300;
  private extraPaths: string[] = [];
  private pathListeners = new Set<(filePath: string, kind: FileChangePayload['kind']) => void>();

  /**
   * `projectPaths` are workspace-relative folders or files the project wants watched (its
   * knowledge base, its `watch` list from cockpit.yaml, cockpit.yaml itself). The spec ticket
   * folders are always watched, by TicketFoldersWatcher, which does not lock them.
   */
  constructor(
    private workspaceRoot: string,
    private wsServer: WebSocketServer,
    private projectPaths: string[] = [],
    private ticketWatchDeps?: WatchDeps,
  ) {}

  start(): void {
    // Watch only the directories we care about rather than the entire workspace.
    // The full workspace contains ~100K files; scanning all of them at startup
    // blocks the Electron main process and makes the app feel sluggish.
    const watchPaths = [...new Set(this.projectPaths)]
      .map((p) => path.resolve(this.workspaceRoot, p))
      .concat(this.extraPaths);

    this.watcher = watch(watchPaths, {
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        '**/dist/**',
        '**/build/**',
        '**/.gradle/**',
        '**/*.class',
        '**/*.jar',
        // Reported by ticketFolders; a handle on them here would lock them on Windows (DC-0013).
        (file) => isTicketPath(this.workspaceRoot, file),
      ],
      persistent: true,
      ignoreInitial: true,
      depth: 10,
    });

    const events = ['change', 'add', 'unlink', 'addDir', 'unlinkDir'] as const;
    for (const eventName of events) {
      this.watcher.on(eventName, (filePath: string) => {
        this.debouncedEmit(filePath, eventName);
      });
    }

    this.watcher.on('error', (error) => {
      console.error('Watcher error:', error);
    });

    this.ticketFolders = new TicketFoldersWatcher(this.workspaceRoot, (file, kind) => this.debouncedEmit(file, kind), this.ticketWatchDeps);
    this.ticketFolders.start();
  }

  /** Every raw change under the watched folders, before debouncing; returns an unsubscribe function. */
  onPath(listener: (filePath: string, kind: FileChangePayload['kind']) => void): () => void {
    this.pathListeners.add(listener);
    return () => this.pathListeners.delete(listener);
  }

  /**
   * Watches another workspace (DC-0002): closes the current watcher and starts again on the new root
   * and project paths if it was running. Path listeners and extra paths are kept.
   */
  retarget(workspaceRoot: string, projectPaths: string[]): void {
    const running = this.watcher !== null;
    this.stop();
    this.workspaceRoot = workspaceRoot;
    this.projectPaths = [...projectPaths];
    if (running) this.start();
  }

  /** Files outside the fixed folders, such as extra API Explorer template sources; replaces the previous set. */
  setExtraPaths(paths: string[]): void {
    const previous = this.extraPaths;
    this.extraPaths = [...paths];
    if (!this.watcher) return; // applied by start()
    const removed = previous.filter((p) => !this.extraPaths.includes(p));
    const added = this.extraPaths.filter((p) => !previous.includes(p));
    if (removed.length) this.watcher.unwatch(removed);
    if (added.length) this.watcher.add(added);
  }

  stop(): void {
    this.ticketFolders?.stop();
    this.ticketFolders = null;
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    if (this.specTicketsTimer) clearTimeout(this.specTicketsTimer);
    this.specTicketsTimer = null;
  }

  private debouncedEmit(filePath: string, kind: FileChangePayload['kind']): void {
    for (const listener of this.pathListeners) listener(filePath, kind);
    if (isTicketPath(this.workspaceRoot, filePath) && !VERIFY_LOG.test(filePath)) {
      this.emitSpecTicketsChanged(filePath);
    }

    const key = `${kind}:${filePath}`;
    const existing = this.debounceTimers.get(key);
    if (existing) clearTimeout(existing);

    this.debounceTimers.set(
      key,
      setTimeout(() => {
        this.debounceTimers.delete(key);
        const eventType = kind === 'change' ? 'file:changed' : kind === 'add' || kind === 'addDir' ? 'file:created' : 'file:deleted';
        this.wsServer.broadcast({
          type: eventType,
          timestamp: Date.now(),
          payload: { path: filePath, kind } satisfies FileChangePayload,
        });
      }, this.debounceMs),
    );
  }

  /** One trailing event per burst (e.g. `spec archive` moving a ticket), whatever the file. */
  private emitSpecTicketsChanged(filePath: string): void {
    if (this.specTicketsTimer) clearTimeout(this.specTicketsTimer);
    this.specTicketsTimer = setTimeout(() => {
      this.specTicketsTimer = null;
      this.wsServer.broadcast({
        type: 'specs:tickets-changed',
        timestamp: Date.now(),
        payload: { path: filePath } satisfies SpecTicketsChangedPayload,
      });
    }, this.debounceMs);
  }
}
