export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isFile: boolean;
  extension: string;
  size: number;
}

export interface FsStat {
  size: number;
  isDirectory: boolean;
  isFile: boolean;
  created: number;
  modified: number;
}

export interface FsFailure {
  ok: false;
  code: 'outside-workspace' | 'not-found' | 'unreadable';
  message: string;
}

export type FsResult<T> = { ok: true; value: T } | FsFailure;
