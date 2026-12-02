import * as fs from 'fs';
import * as path from 'path';
import { PROJECT_CONFIG_FILE, parseProjectConfig } from '../../shared/projectConfig';
import type { WorkspaceEntry } from '../../shared/types/workspaces';

type ExecFile = (
  cmd: string,
  args: string[],
  opts: Record<string, unknown>,
  cb: (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void,
) => unknown;

const GIT_TIMEOUT_MS = 5_000;

/**
 * The repositories the workspace selector offers (SPEC-0086), in this order:
 * - the current workspace;
 * - the saved ones (Settings → `general.workspaces`);
 * - the sibling folders of the current workspace that contain a `cockpit.yaml`.
 * Each entry is listed once, with its project name and its GitHub `owner/name` from the `origin`
 * remote. git runs without a shell through the injected `execFile`.
 */
export class WorkspacesService {
  constructor(
    private execFile: ExecFile,
    private gitPath: string = 'git',
  ) {}

  async list(current: string, saved: readonly string[]): Promise<WorkspaceEntry[]> {
    const seen = new Map<string, { path: string; saved: boolean; current: boolean }>();
    const add = (p: string, flags: { saved?: boolean; current?: boolean }) => {
      if (!p || !p.trim()) return;
      const abs = path.resolve(p);
      const key = sameKey(abs);
      const prev = seen.get(key);
      seen.set(key, { path: prev?.path ?? abs, saved: !!(prev?.saved || flags.saved), current: !!(prev?.current || flags.current) });
    };
    add(current, { current: true });
    for (const p of saved) add(p, { saved: true });
    for (const sibling of siblingProjects(current)) add(sibling, {});

    return Promise.all(
      [...seen.values()].map(async (w): Promise<WorkspaceEntry> => {
        const available = isDirectory(w.path);
        return {
          path: w.path,
          name: available ? projectName(w.path) : path.basename(w.path),
          repo: available ? githubRepo(await this.origin(w.path)) : '',
          available,
          saved: w.saved,
          current: w.current,
        };
      }),
    );
  }

  private origin(dir: string): Promise<string> {
    return new Promise((resolve) => {
      this.execFile(this.gitPath, ['-C', dir, 'remote', 'get-url', 'origin'], { timeout: GIT_TIMEOUT_MS, windowsHide: true }, (err, stdout) => {
        resolve(err ? '' : (stdout ?? '').trim());
      });
    });
  }
}

/** `https://github.com/o/n(.git)`, `git@github.com:o/n(.git)`, `ssh://git@github.com/o/n` → `o/n`; anything else → ''. */
export function githubRepo(url: string): string {
  const m = url.trim().match(/^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : '';
}

/** Folders next to `current` that hold a cockpit.yaml, sorted by name. */
function siblingProjects(current: string): string[] {
  if (!current) return [];
  const parent = path.dirname(path.resolve(current));
  try {
    return fs
      .readdirSync(parent, { withFileTypes: true })
      .filter((e) => e.isDirectory() && fs.existsSync(path.join(parent, e.name, PROJECT_CONFIG_FILE)))
      .map((e) => path.join(parent, e.name))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

/** The project name a folder's cockpit.yaml declares, else the folder name. */
function projectName(dir: string): string {
  const file = path.join(dir, PROJECT_CONFIG_FILE);
  try {
    if (fs.existsSync(file)) {
      const text = fs.readFileSync(file, 'utf8');
      // Without a `project:` section the schema's default name ("Project") would show; use the folder.
      if (/^\s*project\s*:/m.test(text)) {
        const name = parseProjectConfig(text, file).config.project.name;
        if (name) return name;
      }
    }
  } catch {
    // An unreadable file falls back to the folder name.
  }
  return path.basename(dir);
}

function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** Paths compare case-insensitively on Windows and without a trailing separator. */
function sameKey(abs: string): string {
  const trimmed = abs.replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}
