/**
 * Shared CI types (DC-0003). The renderer calls `window.cockpit.ci.*` over IPC; the main process
 * asks the CI provider (GitHub Actions) and returns these shapes. The view is read-only.
 */

export type CiProviderId = 'github';

/** Normalised run, job and step state shown in the UI. */
export type CiState = 'queued' | 'in_progress' | 'success' | 'failure' | 'cancelled' | 'skipped';

/** Where the token for the provider comes from: saved in Settings, the `gh` CLI, or none. */
export type CiAuthSource = 'token' | 'gh' | 'none';

/** Every `ci:*` call resolves to this: `ok: false` with `code` and `message` instead of throwing. */
export interface CiResult<T> {
  ok: boolean;
  /**
   * no_repo: origin is not a github.com repository; auth: the provider rejected the request
   * (401/403); rate_limited: the API limit is used up; unavailable: network error or timeout;
   * not_found: repository, run or job unknown or not visible; invalid: bad arguments;
   * parse_error: an unexpected response.
   */
  code?: 'no_repo' | 'auth' | 'rate_limited' | 'unavailable' | 'not_found' | 'invalid' | 'parse_error';
  message?: string;
  data?: T;
}

export interface CiStatus {
  provider: CiProviderId;
  /** `owner/name` */
  repo: string;
  auth: CiAuthSource;
}

export interface CiRun {
  id: number;
  /** The workflow's name. */
  workflow: string;
  /** The run's display title (usually the commit message or PR title). */
  title: string;
  branch: string;
  /** Full head commit SHA. */
  sha: string;
  event: string;
  state: CiState;
  /** ISO time the run was created. */
  createdAt: string;
  /** Start → last update when completed, start → now otherwise; null when not started. */
  durationMs: number | null;
  url: string;
}

export interface CiStep {
  number: number;
  name: string;
  state: CiState;
  durationMs: number | null;
}

export interface CiJob {
  id: number;
  name: string;
  state: CiState;
  startedAt: string | null;
  durationMs: number | null;
  steps: CiStep[];
  url: string;
}

export interface CiRunDetail {
  run: CiRun;
  jobs: CiJob[];
  /** `[neededJobId, needingJobId]`: an arrow from the job that must finish first. */
  edges: Array<[number, number]>;
  /** `workflow`: edges come from the workflow file's `needs:`; `none`: it could not be read. */
  graphSource: 'workflow' | 'none';
  /** Jobs no longer queued or in progress. */
  finished: number;
  total: number;
}

/** `ci:token:status`: never contains the token. */
export interface CiTokenStatus {
  saved: boolean;
  source: CiAuthSource;
  encryptionAvailable: boolean;
}

/** `ci:token:set` / `ci:token:clear` result; never contains the token. */
export interface CiTokenSetResult {
  ok: boolean;
  code?: 'invalid' | 'encryption-unavailable' | 'storage-failed';
  message?: string;
}

/** A run or job still to finish. */
export function isActive(state: CiState): boolean {
  return state === 'queued' || state === 'in_progress';
}
