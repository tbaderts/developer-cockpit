import { watch as chokidarWatch } from 'chokidar';
import * as fs from 'fs';
import * as path from 'path';
import type { FileChangePayload } from '../../shared/types/events';

type Kind = FileChangePayload['kind'];
interface Handle { close(): unknown }

/** What the watcher takes from its environment; tests replace it. */
export interface WatchDeps {
  platform: NodeJS.Platform;
  watch: (dir: string, options: { recursive: boolean }, listener: (event: string, filename: string | null) => void) => fs.FSWatcher;
}

const DEFAULT_DEPS: WatchDeps = { platform: process.platform, watch: (dir, options, listener) => fs.watch(dir, options, listener) };
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 60_000;

/** Whether `file` is `specs/changes`, `specs/archive` or anything below them. */
export function isTicketPath(workspaceRoot: string, file: string): boolean {
  return /^specs[\\/](changes|archive)([\\/]|$)/.test(path.relative(workspaceRoot, file));
}

/**
 * Watches the spec ticket folders without locking them (DC-0013). On Windows a folder cannot be
 * renamed while a watcher has a handle on a folder inside it, and `spec archive` renames ticket
 * folders. So Windows and macOS get one recursive handle on `specs`; there it is native. Elsewhere it
 * would be emulated with a handle per folder, which locks nothing, so chokidar does that job.
 */
export class TicketFoldersWatcher {
  private readonly specs: string;
  private handle: Handle | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private retryMs = FIRST_RETRY_MS;
  private running = false;

  constructor(
    private workspaceRoot: string,
    private onChange: (filePath: string, kind: Kind) => void,
    private deps: WatchDeps = DEFAULT_DEPS,
  ) {
    this.specs = path.join(workspaceRoot, 'specs');
  }

  start(): void {
    this.running = true;
    this.open();
  }

  stop(): void {
    this.running = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.close();
  }

  private close(): void {
    this.handle?.close();
    this.handle = null;
  }

  private open(): void {
    try {
      if (!isDirectory(this.specs)) this.waitForSpecs();
      else if (this.deps.platform === 'win32' || this.deps.platform === 'darwin') this.watchNative();
      else this.watchWithChokidar();
    } catch (e: unknown) {
      this.retry(e);
    }
  }

  /** `specs` does not exist (yet): watch the workspace root alone until it appears. */
  private waitForSpecs(): void {
    const check = () => {
      if (!this.running || !isDirectory(this.specs)) return;
      this.close();
      this.open();
      this.reportAll(); // tickets may already be in it
    };
    this.watchFolder(this.workspaceRoot, false, check);
    check(); // created just before the watch began
  }

  private watchNative(): void {
    this.watchFolder(this.specs, true, (event, filename) => {
      // The folder itself is gone: an error on some versions of Node, a rename on others.
      if (event === 'rename' && !isDirectory(this.specs)) return this.retry(null);
      this.retryMs = FIRST_RETRY_MS;
      if (filename === null) return this.reportAll(); // Windows lost track: too many changes at once
      const file = path.join(this.specs, filename);
      if (!isTicketPath(this.workspaceRoot, file)) return;
      const stat = statOrNull(file);
      if (!stat) this.onChange(file, 'unlink');
      else if (event === 'rename') this.onChange(file, stat.isDirectory() ? 'addDir' : 'add');
      else if (!stat.isDirectory()) this.onChange(file, 'change');
    });
  }

  private watchWithChokidar(): void {
    const watcher = chokidarWatch(this.specs, {
      ignored: (file) => path.relative(this.specs, file) !== '' && !isTicketPath(this.workspaceRoot, file),
      persistent: true,
      ignoreInitial: true,
      depth: 10,
    });
    this.handle = watcher;
    watcher.on('all', (event, file) => {
      if (this.handle !== watcher) return;
      if (event === 'unlinkDir' && path.relative(this.specs, file) === '') this.retry(null);
      else if (isTicketPath(this.workspaceRoot, file)) {
        this.retryMs = FIRST_RETRY_MS;
        this.onChange(file, event as Kind);
      }
    });
    watcher.on('error', (e) => this.handle === watcher && console.warn('[watcher] specs:', e));
  }

  private watchFolder(dir: string, recursive: boolean, listener: (event: string, filename: string | null) => void): void {
    const handle = this.deps.watch(dir, { recursive }, (event, filename) => {
      if (this.handle === handle) listener(event, filename);
    });
    this.handle = handle;
    handle.on('error', (e) => this.handle === handle && this.retry(e)); // e.g. the folder was deleted
  }

  /** Opens again after a pause that grows while it keeps failing. */
  private retry(reason: unknown): void {
    this.close();
    if (!this.running) return;
    if (reason) console.warn(`[watcher] specs: ${reason instanceof Error ? reason.message : String(reason)}; retrying in ${this.retryMs / 1000}s`);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.open();
      if (this.handle) this.reportAll(); // changes meanwhile were missed
    }, this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
  }

  /** "Something changed": the views read all tickets again. */
  private reportAll(): void {
    this.onChange(path.join(this.specs, 'changes'), 'change');
  }
}

function statOrNull(file: string): fs.Stats | null {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

function isDirectory(dir: string): boolean {
  return statOrNull(dir)?.isDirectory() ?? false;
}
