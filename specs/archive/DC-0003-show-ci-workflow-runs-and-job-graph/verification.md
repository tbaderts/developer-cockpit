# Verification — DC-0003: Show CI workflow runs and job graph

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests below ran in the latest `spec verify` (`evidence/developer-cockpit-2.log`, `npm test`
exit 0) and were additionally listed by name with `--reporter=verbose` (85 passed, 0 skipped, 0
failed across the ten CI/AC test files, after the review fixes).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Runs listed newest first with workflow, branch, short SHA, state, duration; current-branch filter | `BuildsView.test.tsx#checkout: the current-branch filter follows a checkout between visits`; `GitHubActionsProvider.test.ts#runs maps and sorts runs newest first`, `#runs passes the branch filter and the token`; `BuildsView.test.tsx#AC-1: lists runs with workflow, branch, short sha, state and duration`, `#AC-1: current-branch filter asks for the checked-out branch` | PASS |
| AC-2 | Mermaid flowchart: node per job, edge per `needs`, state class; "n of m jobs finished" | `GitHubActionsProvider.test.ts#run builds edges from workflow needs`, `#run maps matrix and reusable job names`, `#run without a readable workflow has no edges`, `#run counts finished jobs`; `ciGraph.test.ts` (5 tests incl. state classes, edges, escaping); `BuildsView.test.tsx#AC-2: selecting a run shows the job graph and n of m jobs finished` | PASS |
| AC-3 | Steps in order with state and duration; failed job shows last ≤ 200 log lines | `GitHubActionsProvider.test.ts#steps ordered with state and duration`, `#jobLog returns the last 200 lines`; `BuildsView.test.tsx#AC-3: expanding a job lists its steps`, `#AC-3: a failed job shows its log tail` | PASS |
| AC-4 | Refresh while runs active; none when all completed or unmounted; no overlap | `BuildsView.test.tsx#selected run: its jobs are fetched again on a tick…`, `#overlap: selecting a run while a tick hangs waits for it`, `#rate limit: …` (2), `#AC-4: polls every 10 s while a run is active`, `#polls every 60 s without a token…`, `#stops polling when all runs completed`, `#no requests after unmount`, `#ticks never overlap`; `GitHubActionsProvider.test.ts#sends If-None-Match and reuses the body on 304`, `#run reads the workflow file of a commit only once` | PASS |
| AC-5 | Badges on branch rows and commits with a run; none otherwise | `CiBadges.test.tsx#loads badges when it opens and again on Refresh` (Git Overview); `CiBadges.test.tsx#branch rows show the latest run state`, `#remote branch names match without the remote prefix`, `#commit rows show the run state for their sha`, `#rows without a run show no badge`, `#loadBadges asks once…`, `#Branch Manager loads the badges when it opens` | PASS |
| AC-6 | Token order saved → gh → none; renderer can set/clear/status but never read; never logged | `CiService.test.ts#uses the saved token`, `#falls back to gh auth token`, `#unauthenticated without either`, `#never logs or returns the token`; `CiTokenStore.test.ts` (5 tests); `ci.ipc.test.ts#token status never contains the token`; `SettingsCiToken.test.tsx` (3 tests) | PASS |
| AC-7 | Every failure resolves with a code; view shows a specific message, keeps last data | `#banner: …` (2, BuildsView); exact message per code asserted in the provider test; `GitHubActionsProvider.test.ts#maps 401, 403 rate limit, 403, 404, network error and bad JSON to codes`; `CiService.test.ts#non-GitHub origin returns no_repo`; `ci.ipc.test.ts#every channel resolves with invalid on bad arguments`, `#a throwing service resolves unavailable`; `BuildsView.test.tsx#AC-7: shows a message per error code`, `#keeps the last runs on a failed refresh`, `#shows no runs yet` | PASS |
| AC-8 | No project specifics; existing settings files load unchanged | `noProjectSpecifics.test.ts` (2 tests), `ConfigService.test.ts` (18 tests); `CockpitConfig` is unchanged (`git diff src/shared/types/config.ts` empty) | PASS |

Live check (not part of the gate): the compiled `GitHubActionsProvider` was run against the public
`actions/checkout` repository without a token: 50 runs mapped, a run's detail with jobs and steps
loaded, the ETag request repeated, a workflow file parsed (that workflow has no `needs:`, so no
edges, correctly), a dynamic workflow without a file fell back to `graphSource: 'none'`, and the job
log was refused with `auth` (GitHub requires a token for logs), as documented.

## Goal Assessment

Goal: *"developer-cockpit has some source control features for managing git and branches. Add
something that gives information about git actions & builds, maybe with some graph that displays
the tasks and progress."*

The Builds view gives the CI information (runs, state, duration, failing job and its log) and the
graph of tasks (jobs) with their progress (colour per state, "n of m jobs finished", steps with
durations, live refresh while running). Branch Manager and the commit log show CI state where the
developer already works. The requester would recognise this as the asked-for feature.

Deliberately left out (proposal Scope): providers other than GitHub Actions, GitHub Enterprise,
re-run/cancel actions, pull requests and issues, live log streaming, a timing (Gantt) chart, and a
local build runner. "git actions" was read as GitHub Actions; if the requester meant local git
operations' progress, that is not covered. Without a token the view works for public repositories
only and polls once a minute.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | Repository derived from `origin` (`CiService.repo`); only the public `api.github.com` host is named. `noProjectSpecifics.test.ts` passes. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | PASS | Provider issues GET requests only (`GitHubActionsProvider.request`); no re-run/cancel. The only write is the user's own token, locally. |
| P-03 | The renderer reaches the system only through preload IPC | PASS | Renderer uses `window.cockpit.ci.*` and `window.cockpit.git.getStatus`; no Node imports or GitHub `fetch` in `src/renderer` (grep). Types in `src/shared/types/ci.ts`. |
| P-04 | External commands run without a shell, with validated arguments | PASS | `git -C <root> remote get-url origin` and `gh auth token` via injected `execFile` with fixed argument arrays; branch validated by `BRANCH` regex (no leading `-`), ids as positive safe integers, then only used in URLs via `URLSearchParams`/numbers. |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | `CiResult<T>` everywhere; `CiService.guard` and `ci.ipc.ts` `safe` wrappers; `[ci]` log prefix; store keeps last data (`connectionLost`). Tested in `ci.ipc.test.ts`. |
| P-06 | Settings and contracts evolve compatibly | PASS | `CockpitConfig` untouched; IPC gains an additive `ci` area; token in a new separate file. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Every AC traced above. Tests were written before the code for each task and seen failing (module missing or assertion), except `SettingsCiToken.test.tsx`, which was written first but not run before `CiTokenSection` existed. Re-review: PASS. |
| P-08 | Simplicity and dependencies | PASS | No new npm dependency (`package.json` unchanged); uses `fetch`, `yaml`, `mermaid` already present. |
| P-09 | Documentation follows behaviour | PASS | README views table, new `## Builds` section (token order, rate limits, polling, badges), Settings row; `spec/03-features.md` §5 note. |

## Independent Review

First review (spec-reviewer, verdict NOT MET) and how each finding was resolved. The ticket went
back to implement (`spec reopen … implement`), tasks T-20…T-25 were added and done test-first, and
`spec verify` was re-run after the last code change.

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | blocking | Evidence stale after my own rate-limit fix; verification.md unfilled | Fixed: `spec verify` re-run after the last code change (PASS); this document filled |
| 2 | major | "Current branch" used the branch read at first load (stale after a checkout) | Fixed (T-20): branch re-read on every refresh and filter change, status and branch re-read when the view opens. Test `BuildsView.test.tsx#checkout: the current-branch filter follows a checkout between visits` |
| 3 | major | AC-4 refetch of the selected run's jobs untested | Fixed (T-21): `#selected run: its jobs are fetched again on a tick and the header updates` |
| 4 | minor | `setFilter`/`select` could overlap a poll | Fixed (T-21): one serial request queue in the store; `#overlap: selecting a run while a tick hangs waits for it` |
| 5 | minor | Unauthenticated budget still > 60/h with a run selected; rate-limited detail did not pause | Fixed (T-21, T-24): detail `rate_limited` pauses polling (`#rate limit: a rate-limited detail answer pauses polling`); design note corrected (3 requests per tick; a token is the real fix, README says so) |
| 6 | minor | Branch check refused legal names (+, @, #, non-ASCII) | Fixed (T-22): any name without control characters or a leading `-`, ≤ 255; `ci.ipc.test.ts#passes valid arguments through` |
| 7 | minor | "Connection lost" shown for every failure; failed filter change kept the other filter's runs | Fixed (T-20): only `unavailable` says "Connection lost", others show their own message; filter change clears runs. Tests `#banner: …` (2) |
| 8 | minor | Header auth label and poll interval stale after a token change | Fixed (T-20): status re-read on view open; `#auth label follows a token change between visits` |
| 9 | minor | `spec/03-features.md` said 10 s only | Fixed (T-24) |
| 10 | minor | Git Overview badge loading untested | Fixed (T-23): `CiBadges.test.tsx#loads badges when it opens and again on Refresh`; also AC-7 messages now asserted exactly per code in `GitHubActionsProvider.test.ts` |

Re-review (same spec-reviewer, after T-20…T-25): **verdict MET**, all ten findings confirmed
resolved, every AC PROVEN, all policies PASS, no goal gap. Two new minor findings:

| # | Severity | Finding | Resolution |
|---|---|---|---|
| R1 | minor | In one poll tick the runs and detail requests ran in parallel; a late successful runs answer could clear the pause set by a rate-limited detail answer | Fixed: the tick now loads runs, then the detail (`stores/ci.ts` `refresh`). Test `BuildsView.test.tsx#rate limit: a poll whose run detail is rate-limited stays paused even if the runs answer comes later` (seen failing first). `spec verify` re-run afterwards |
| R2 | minor | Re-opening the view while a refresh from the previous visit is still in flight skips that visit's re-read of status and branch (the next refresh re-reads the branch) | Not fixed: rare edge case with self-correcting effect; listed under Follow-ups |

## Automated Evidence

`evidence/last-run.json` (ran 2026-12-05T07:09:18Z, after the last code change): result **pass**, module
`developer-cockpit`; policy check (changes since main, merge-base b48401b7) no errors, no warnings;
`npm run typecheck` exit 0 (15 s); `npm test` exit 0 (83 s). Earlier runs (06:54Z, 07:05Z) were superseded by the review fixes.

## Follow-ups

- Add a CI workflow to this repository (lint/typecheck/test) so the cockpit's own Builds view has
  data (out of scope, separate chore).
- Re-review finding R2: when the view is reopened while a refresh is still running, queue the
  re-initialisation instead of skipping it.
- Possible later tickets: re-run/cancel with confirmation (P-02 decision), pull requests view,
  GitLab/Azure DevOps providers, a Gantt timing chart of jobs.

## Verdict

Verdict: GOAL MET
