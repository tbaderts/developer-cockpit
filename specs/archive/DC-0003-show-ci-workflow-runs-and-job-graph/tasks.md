# Tasks — DC-0003: Show CI workflow runs and job graph

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes.

## Tasks

- [x] **T-1** Add the shared CI types and the `ci` area of the IPC contract (AC-1, AC-2, AC-3, AC-6, AC-7)
  - files: src/shared/types/ci.ts, src/shared/types/ipc.ts
  - verify: `npm run typecheck` passes after the matching preload stub in T-9 (types compile; checked together with T-9)
- [x] **T-2** Write the failing `CiTokenStore` tests, implement the encrypted token store, make them green (AC-6)
  - files: test/main/CiTokenStore.test.ts, src/main/services/ci/CiTokenStore.ts
  - verify: `npx vitest run test/main/CiTokenStore.test.ts` passes
- [x] **T-3** Write the failing provider tests for runs (mapping, sorting, branch filter, state normalisation) and implement `CiProvider` + `GitHubActionsProvider.runs` with the shared request helper (AC-1)
  - files: test/main/GitHubActionsProvider.test.ts, src/main/services/ci/CiProvider.ts, src/main/services/ci/GitHubActionsProvider.ts
  - verify: `npx vitest run test/main/GitHubActionsProvider.test.ts -t "runs"` passes
- [x] **T-4** Write the failing provider tests for run detail (jobs, steps, workflow `needs` edges incl. matrix/reusable names, no-workflow fallback, finished count) and implement `GitHubActionsProvider.run` (AC-2, AC-3)
  - files: test/main/GitHubActionsProvider.test.ts, src/main/services/ci/GitHubActionsProvider.ts
  - verify: `npx vitest run test/main/GitHubActionsProvider.test.ts -t "run |steps"` passes
- [x] **T-5** Write the failing provider tests for the job log tail, error-code mapping (401, 403 rate limit, 403, 404, network, bad JSON) and ETag/304 reuse, then implement them (AC-3, AC-4, AC-7)
  - files: test/main/GitHubActionsProvider.test.ts, src/main/services/ci/GitHubActionsProvider.ts
  - verify: `npx vitest run test/main/GitHubActionsProvider.test.ts` passes (all)
- [x] **T-6** Write the failing `CiService` tests (repo from origin, `no_repo`, token order saved → gh → none, token never logged or returned, never throws) and implement `CiService` (AC-6, AC-7)
  - files: test/main/CiService.test.ts, src/main/services/ci/CiService.ts
  - verify: `npx vitest run test/main/CiService.test.ts` passes
- [x] **T-7** Write the failing `ci.ipc` tests (argument validation → invalid, a throwing service resolves unavailable, token status has no token) and implement `registerCiIpc` / `resetCiIpc` (AC-6, AC-7)
  - files: test/main/ci.ipc.test.ts, src/main/ipc/ci.ipc.ts
  - verify: `npx vitest run test/main/ci.ipc.test.ts` passes
- [x] **T-8** Wire the CI IPC into the main process: build `CiTokenStore` next to `keyStore`, register `registerCiIpc`, add `resetCiIpc` to the workspace-switch caches (AC-1, AC-7)
  - files: src/main/index.ts
  - verify: `npx tsc -p tsconfig.node.json --noEmit` passes and `npx vitest run test/main/workspaceSwitch.test.ts` passes
- [x] **T-9** Expose `window.cockpit.ci` in preload (AC-1, AC-6)
  - files: src/main/preload.ts
  - verify: `npm run typecheck` passes
- [x] **T-10** Write the failing `ciGraph` tests and implement `jobGraphSource` (nodes with state classes, edges, escaped labels) (AC-2)
  - files: test/renderer/ciGraph.test.ts, src/renderer/lib/ciGraph.ts
  - verify: `npx vitest run test/renderer/ciGraph.test.ts` passes
- [x] **T-11** Write the failing BuildsView tests for the run list, filter, run detail graph and n of m, job steps and failed-job log; implement `stores/ci.ts`, `views/builds/BuildsView.tsx`, `components/CiBadge.tsx` (AC-1, AC-2, AC-3)
  - files: test/renderer/BuildsView.test.tsx, src/renderer/stores/ci.ts, src/renderer/views/builds/BuildsView.tsx, src/renderer/components/CiBadge.tsx
  - verify: `npx vitest run test/renderer/BuildsView.test.tsx -t "lists|filter|graph|steps|log"` passes
- [x] **T-12** Write the failing polling tests (10 s while active, stop when completed, none after unmount, no overlap) and implement the polling effect and `hasActive` (AC-4)
  - files: test/renderer/BuildsView.test.tsx, src/renderer/views/builds/BuildsView.tsx, src/renderer/stores/ci.ts
  - verify: `npx vitest run test/renderer/BuildsView.test.tsx -t "poll|unmount|overlap"` passes
- [x] **T-13** Write the failing error-state tests (message per code, keep last runs on failed refresh, no runs yet) and implement them in the view (AC-7)
  - files: test/renderer/BuildsView.test.tsx, src/renderer/views/builds/BuildsView.tsx, src/renderer/stores/ci.ts
  - verify: `npx vitest run test/renderer/BuildsView.test.tsx` passes (all)
- [x] **T-14** Add the Builds view to navigation (ViewId, NAV_ITEMS, Sidebar icon, ContentArea) (AC-1)
  - files: src/renderer/stores/navigation.ts, src/renderer/components/layout/Sidebar.tsx, src/renderer/components/layout/ContentArea.tsx
  - verify: `npm run typecheck` passes and `npx vitest run test/renderer` passes
- [x] **T-15** Write the failing badge tests and add `loadBadges` / selectors plus badges to BranchList and CommitLog, loaded from BranchManagerView and GitOverviewView (AC-5)
  - files: test/renderer/CiBadges.test.tsx, src/renderer/stores/ci.ts, src/renderer/views/branch-manager/BranchList.tsx, src/renderer/views/branch-manager/BranchManagerView.tsx, src/renderer/views/git-overview/CommitLog.tsx, src/renderer/views/git-overview/GitOverviewView.tsx
  - verify: `npx vitest run test/renderer/CiBadges.test.tsx` passes
- [x] **T-16** Write the failing Settings test and add `CiTokenSection` to SettingsView (save, clear, source shown, token never displayed) (AC-6)
  - files: test/renderer/SettingsCiToken.test.tsx, src/renderer/views/settings/CiTokenSection.tsx, src/renderer/views/settings/SettingsView.tsx
  - verify: `npx vitest run test/renderer/SettingsCiToken.test.tsx test/renderer/SettingsView.test.tsx` passes
- [x] **T-17** Confirm project neutrality and settings compatibility with the existing tests (AC-8)
  - files: (none; test/main/noProjectSpecifics.test.ts, test/main/ConfigService.test.ts)
  - verify: `npx vitest run test/main/noProjectSpecifics.test.ts test/main/ConfigService.test.ts` passes
- [x] **T-18** Document the Builds view: README views table, `## Builds` section, Settings CI token; note in `spec/03-features.md` §5 Pipelines (P-09)
  - files: README.md, spec/03-features.md
  - verify: `README.md` contains a `## Builds` section and the Source Control row lists Builds; `spec/03-features.md` §5 mentions DC-0003
- [x] **T-19** Run spec verify
  - files: (none)
  - verify: `node specs/tools/spec.mjs verify DC-0003` exits 0

- [x] **T-20** Re-read the checked-out branch and CI status when the view opens and on every refresh; clear the runs on a filter change (review findings 2, 7, 8) (AC-1, AC-7)
  - files: test/renderer/BuildsView.test.tsx, src/renderer/stores/ci.ts, src/renderer/views/builds/BuildsView.tsx
  - verify: `npx vitest run test/renderer/BuildsView.test.tsx -t "checkout|banner|auth label"` passes
- [x] **T-21** Serialise all CI requests of the store (ticks skip, user actions queue), refetch the selected run on ticks, pause on a rate-limited detail answer (review findings 3, 4, 5) (AC-4)
  - files: test/renderer/BuildsView.test.tsx, src/renderer/stores/ci.ts
  - verify: `npx vitest run test/renderer/BuildsView.test.tsx -t "selected run|overlap|rate limit"` passes
- [x] **T-22** Accept every git-legal branch name in `ci:runs` (no leading `-`, no control characters, ≤ 255) (review finding 6) (AC-1, AC-7)
  - files: test/main/ci.ipc.test.ts, src/main/ipc/ci.ipc.ts
  - verify: `npx vitest run test/main/ci.ipc.test.ts` passes
- [x] **T-23** Assert the specific message per error code in the provider test; test Git Overview loading badges on open and refresh (review findings AC-7, 10) (AC-5, AC-7)
  - files: test/main/GitHubActionsProvider.test.ts, test/renderer/CiBadges.test.tsx
  - verify: `npx vitest run test/main/GitHubActionsProvider.test.ts test/renderer/CiBadges.test.tsx` passes
- [x] **T-24** Fix doc drift: spec/03-features.md polling note, design note on requests per tick (review findings 5, 9)
  - files: spec/03-features.md, specs/changes/DC-0003-show-ci-workflow-runs-and-job-graph/design.md
  - verify: `spec/03-features.md` mentions 60 s without a token
- [x] **T-25** Run spec verify again
  - files: (none)
  - verify: `node specs/tools/spec.mjs verify DC-0003` exits 0

## Notes

- T-1 and T-9 are checked together: the `CockpitAPI` type and preload must change in step for
  `npm run typecheck`. T-1 is ticked once T-9's typecheck passes.
- T-8 needs T-2 and T-7.
- T-20…T-25 were added after the independent review (verify stage) found a stale current-branch
  filter, untested detail polling and several minor issues; see verification.md → Independent Review.
