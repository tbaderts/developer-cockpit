# Verification — DC-0002: Switch workspace without restarting

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Selecting B resolves ok, saves B, no relaunch/exit | `test/main/workspaces.ipc.test.ts` "select saves the workspace and switches without relaunching (DC-0002)" (asserts `{ ok: true }`, `switched` called once, `general.workspaceRoot` = B); `src/main/index.ts` no longer calls `app.relaunch`/`app.exit` (typecheck in evidence/developer-cockpit-1.log) (evidence/developer-cockpit-2.log) | PASS |
| AC-2 | fs, Git, requirements, KB, spec tickets answer from B | `test/main/workspaceSwitch.test.ts` "reset IPC caches answer from the new workspace": real services on two git workspaces; after save + reset, `fs:readDir`, `git:getStatus`, `requirements:getCapabilities`, `kb:search`, `specTickets:list` all return B's data and not A's (evidence/developer-cockpit-2.log) | PASS |
| AC-3 | Watcher reports B's changes, not A's | `test/main/WatcherService.test.ts` "retarget watches the new workspace and no longer the old one (DC-0002)" (evidence/developer-cockpit-2.log) | PASS |
| AC-4 | Page reloads once, last; selector shows B | `workspaceSwitch.test.ts` "moves every part to the new workspace, then reloads the page once, last" (the production `switchSteps` list that `index.ts` runs) and "runs every step in order and reloads last"; `workspaces.ipc.test.ts` "after a switch the list marks the new workspace current (DC-0002)"; `test/renderer/WorkspaceSwitcher.test.tsx` (wording "Switch", no restart; panel closes on success) (evidence/developer-cockpit-2.log) | PASS |
| AC-5 | Assistant KB and storyboards use B's roots | `workspaceSwitch.test.ts` "the assistant KB is rebuilt on the new workspace" (search finds B's doc); `test/main/ai.ipc.test.ts` "the tool sets follow the assistant KB after a workspace switch (DC-0002)" (`ai:run` and `ai:kbChat` rebuild their tools with B's KB, reuse them while the KB is unchanged); `test/main/storyboards.ipc.test.ts` "reconfigure on another workspace lists its storyboards (DC-0002)"; both wired as steps in `switchWorkspace` (evidence/developer-cockpit-2.log) | PASS |
| AC-6 | Selecting the current workspace does nothing | `workspaces.ipc.test.ts` "selecting the current workspace does nothing (DC-0002)" (`{ ok: true }`, `switched` not called, settings file unchanged) (evidence/developer-cockpit-2.log) | PASS |
| AC-7 | Refused or failed save → `{ ok:false, code, message }`, nothing rebound | `workspaces.ipc.test.ts` "select refuses a path that is not listed", "refuses to switch while COCKPIT_WORKSPACE_ROOT pins the workspace", "select refuses a saved workspace whose folder is gone", "a failed save is reported, not thrown, and does not switch" — each asserts `ok: false` and `switched` not called (evidence/developer-cockpit-2.log) | PASS |
| AC-8 | A failing rebind step is logged `[workspaces]`, others still run, reload still happens, call resolves | `workspaceSwitch.test.ts` "a failing step is logged and the rest still run" (two failing steps logged with `[workspaces]` prefix, `reload` still runs, resolves); `workspaces.ipc.test.ts` "a failing switch is logged and still resolves ok (DC-0002)" (evidence/developer-cockpit-2.log) | PASS |

## Goal Assessment

The goal is that switching workspace no longer restarts or exits the cockpit, and in particular no
longer kills `npm run dev`. The relaunch/exit call is gone from the main process; the switch now
rebinds the workspace-bound services in-process and reloads only the window's page, which in dev
reloads from the still-running Vite server. The requester would recognise this as met.

Deliberate gaps, all stated in the proposal's Out of scope: view state (open documents, selections)
resets with the page reload; a workspace-root change in Settings still applies at the next start;
work already running for the old workspace (an AI chat, a spec CLI run) is not cancelled. None of
these contradict the goal. The end-to-end behaviour in a live Electron window (the actual
`webContents.reload()` under `npm run dev`) is covered by unit tests of each part plus the wiring in
`switchSteps`, not by an Electron E2E test.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | No project-specific paths or names; all roots come from config / `cockpit.yaml`. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No infrastructure view touched. |
| P-03 | The renderer reaches the system only through preload IPC | PASS | Renderer change is wording in `WorkspaceSwitcher`; switch runs in main via `workspaces:select`. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No new external commands. |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | `workspaces:select` resolves `{ ok: true }` even when the switch fails (logged); refusals return `{ ok:false, code, message }` (AC-7/AC-8 tests). |
| P-06 | Settings and contracts evolve compatibly | PASS | `workspaces:select` result type unchanged; settings fields unchanged. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Every AC traced to a passing test above. The review fixes were test-first: the AI tool-cache test failed (tools kept KB A) before the `ai.ipc.ts` change. |
| P-08 | Simplicity and dependencies | PASS | No new dependencies; small `runSwitchSteps` helper and per-IPC `reset*` functions. |
| P-09 | Documentation follows behaviour | PASS | README "Workspace selector" paragraph describes the in-process switch, reload, view-state reset, and the Settings path applying at next start. |

## Independent Review

The spec-reviewer agent reviewed twice.

**First review: GOAL NOT MET.** Findings and how each was resolved:
1. [blocking] The AI assistant kept searching workspace A's KB after a switch. `ai.ipc.ts` cached
   its tool sets on the AI config only, and those tools hold the `KbService` they were built with.
   **Fixed** (T-10, test first): `toolsFor` and the KB chat's local tool set are now also keyed on
   the assistant's KB instance. Test: `ai.ipc.test.ts` "the tool sets follow the assistant KB after
   a workspace switch (DC-0002)". It failed before the fix and passes after.
2. [major] The real switch step list in `index.ts` was untested. **Fixed** (T-11): the list is now
   `switchSteps(targets)` in `workspaceSwitch.ts`, tested for order with reload once and last. A
   missing window makes `reload` throw, so that case is logged.
3. [minor] A stale "relaunches" doc comment in `src/shared/types/ipc.ts`. **Fixed** (T-12).
4. [minor] The switcher panel could hang if the reload failed. **Fixed** (T-12): the panel closes on
   `ok: true`, and the renderer test covers it.
5. [minor] verification.md was not written yet. **Resolved** by this document.

**Second review, after the fixes and a fresh `spec verify`: GOAL MET.** Findings 1–4 are confirmed
resolved, every AC is PROVEN, and every policy is PASS (P-02 N/A). Two new minor findings, both
accepted:
- The first AI run after a switch closes the cached tools while a run started on A may still be
  using them. This pattern already existed for config changes, and in-flight work for the old
  workspace is out of scope in the proposal. Listed under Follow-ups.
- The target bindings inside `switchWorkspace()` are glue code checked only by typecheck. The
  reviewer accepted this because the order and each part are tested.

## Automated Evidence

`evidence/last-run.json`: ran 2026-12-02T11:33:42Z, after the review fixes (earlier runs at
2026-12-01T20:08Z and 2026-12-02T11:29Z also passed, before the fixes), result `pass`, module `developer-cockpit`.
Policy check: no errors, no warnings (scope: changes since main, merge-base ae647ab0).
Commands: `npm run typecheck` exit 0 (15 s, evidence/developer-cockpit-1.log); `npm test` exit 0
(86 s, evidence/developer-cockpit-2.log: 130 test files passed / 1 skipped, 834 tests passed /
16 skipped; none of the skipped tests belong to DC-0002).

## Follow-ups

- Route a workspace-root change in Settings through the same in-process switch (out of scope here).
- Let AI runs already in flight keep their tool set when the tools are rebuilt: close the old set
  only after its runs end. This affects config changes as well as switches.

## Verdict

Verdict: GOAL MET
