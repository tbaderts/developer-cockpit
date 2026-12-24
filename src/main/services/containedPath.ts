import * as fs from 'fs';
import * as path from 'path';
import type { FsFailure } from '../../shared/types/fs';

/** True if `file` is `dir` or below it; a sibling that merely shares the prefix (`dir-old/`) is not. */
export function isWithin(file: string, dir: string): boolean {
  return file === dir || file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/** True if `file` is on the drive or network share of one of the roots. Always true outside Windows. */
export function onSameDrive(file: string, roots: string[], p: Pick<typeof path, 'parse'> = path): boolean {
  const drive = (f: string) => p.parse(f).root.toLowerCase();
  return roots.some((root) => drive(root) === drive(file));
}

const OUTSIDE: FsFailure = { ok: false, code: 'outside-workspace', message: 'This path is outside the workspace.' };

/** A failed read as a typed answer. */
export function fsFailure(err: unknown): FsFailure {
  const { code, message } = err as NodeJS.ErrnoException;
  return { ok: false, code: code === 'ENOENT' ? 'not-found' : 'unreadable', message };
}

/** The real path of `file`, or of its nearest parent that has one. */
function nearestRealPath(file: string): string {
  try {
    return fs.realpathSync.native(file);
  } catch (err) {
    const parent = path.dirname(file);
    if (parent === file) throw err;
    return nearestRealPath(parent);
  }
}

/**
 * Resolves a requested path below `root` and refuses it when it leads outside, itself or through links
 * (DC-0017). Real paths are compared, so a root reached through a link or written in another case on
 * Windows works. `path` is the path as asked for, `realPath` the one to read.
 */
export function resolveInside(root: string, requested: string): { ok: true; path: string; realPath: string } | FsFailure {
  try {
    const realRoot = fs.realpathSync.native(root);
    const resolved = path.resolve(root, requested);
    // By text alone: on Windows, resolving a path on a network share would contact its server.
    if (!onSameDrive(resolved, [path.resolve(root), realRoot])) return OUTSIDE;
    // A missing file behind a link that leads outside is refused, not reported as missing.
    if (!isWithin(nearestRealPath(resolved), realRoot)) return OUTSIDE;
    const realPath = fs.realpathSync.native(resolved);
    return isWithin(realPath, realRoot) ? { ok: true, path: resolved, realPath } : OUTSIDE;
  } catch (err) {
    return fsFailure(err);
  }
}
