import * as fs from 'fs';
import * as path from 'path';
import type { FsEntry, FsResult, FsStat } from '../../shared/types/fs';
import { fsFailure, resolveInside } from './containedPath';

/** Reads the workspace for the File Explorer; anything outside it is refused, also through links. */
export class FsService {
  constructor(private workspaceRoot: string) {}

  private read<T>(requested: string, reader: (realPath: string, asRequested: string) => T): FsResult<T> {
    const inside = resolveInside(this.workspaceRoot, requested);
    if (!inside.ok) {
      if (inside.code === 'outside-workspace') console.warn(`[fs] refused ${requested}: outside the workspace`);
      return inside;
    }
    try {
      return { ok: true, value: reader(inside.realPath, inside.path) };
    } catch (err) {
      return fsFailure(err);
    }
  }

  /** The entries of a folder, folders first; none when the folder does not exist. */
  readDir(dirPath: string): FsResult<FsEntry[]> {
    const result = this.read(dirPath, (realPath, asRequested) =>
      fs
        .readdirSync(realPath, { withFileTypes: true })
        .filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules')
        .map((e) => {
          let size = 0;
          try {
            if (e.isFile()) size = fs.statSync(path.join(realPath, e.name)).size;
          } catch { /* ignore */ }
          return {
            name: e.name,
            path: path.join(asRequested, e.name),
            isDirectory: e.isDirectory(),
            isFile: e.isFile(),
            extension: e.isFile() ? path.extname(e.name) : '',
            size,
          };
        })
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
          return a.name.localeCompare(b.name);
        }));
    return !result.ok && result.code === 'not-found' ? { ok: true, value: [] } : result;
  }

  readFile(filePath: string): FsResult<string> {
    return this.read(filePath, (realPath) => fs.readFileSync(realPath, 'utf-8'));
  }

  stat(filePath: string): FsResult<FsStat> {
    return this.read(filePath, (realPath) => {
      const s = fs.statSync(realPath);
      return {
        size: s.size,
        isDirectory: s.isDirectory(),
        isFile: s.isFile(),
        created: s.birthtimeMs,
        modified: s.mtimeMs,
      };
    });
  }
}
