import type { CiProviderId, CiResult, CiRun, CiRunDetail } from '../../../shared/types/ci';

/**
 * A CI system the Builds view can read (DC-0003): the pipeline half of the planned `SCMAdapter`
 * (spec/08-extension-points.md §1.1). Read-only; every method resolves to a `CiResult`, never throws.
 * `repo` is `owner/name`; `token` is undefined for unauthenticated requests.
 */
export interface CiProvider {
  readonly id: CiProviderId;
  /** Runs newest first; only `branch`'s when given. */
  runs(repo: string, branch: string | undefined, token: string | undefined): Promise<CiResult<CiRun[]>>;
  /** A run with its jobs, steps and job dependency edges. */
  run(repo: string, runId: number, token: string | undefined): Promise<CiResult<CiRunDetail>>;
  /** The last lines of a job's log. */
  jobLog(repo: string, jobId: number, token: string | undefined): Promise<CiResult<string>>;
}
