# Tasks — DC-0002: Switch workspace without restarting

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes. Keep tasks small (one focused change, about one
> red→green cycle) and in dependency order:
>
> 1. Contracts (oms-contracts) and regeneration
> 2. Migration (new Liquibase changelog)
> 3. Behaviour, one task per AC or slice: write the failing test, implement, make it green
> 4. Wiring: API, messaging, configuration
> 5. Observability (logs, metrics)
> 6. Knowledge base and docs
> 7. Full verification (`spec verify`)
>
> Format, which the gate parses:
>
> ```
> - [ ] **T-1** Imperative summary (AC-1, AC-2)
>   - files: path/one.java, path/two.yaml
>   - verify: `./gradlew test --tests 'org.example.oms…SomeTest'` passes
> ```
>
> Every AC must be covered by at least one task, and every task needs a `verify:` line. Tasks may
> be added during implementation; record why under Notes.

## Tasks

- [x] **T-1** Write the failing retarget test, then add `WatcherService.retarget(root, projectPaths)` (AC-3)
  - files: test/main/WatcherService.test.ts, src/main/services/WatcherService.ts
  - verify: `npx vitest run test/main/WatcherService.test.ts` passes, including "retarget watches the new workspace and no longer the old one (DC-0002)"
- [x] **T-2** Write the failing tests for `runSwitchSteps` and `nextAssistantKb`, then add `src/main/workspaceSwitch.ts` (AC-4, AC-5, AC-8)
  - files: test/main/workspaceSwitch.test.ts, src/main/workspaceSwitch.ts
  - verify: `npx vitest run test/main/workspaceSwitch.test.ts` passes, including "runs every step in order and reloads last", "a failing step is logged and the rest still run" and "the assistant KB is rebuilt on the new workspace"
- [x] **T-3** Write the failing cache-reset test, then export `resetFsIpc`, `resetGitIpc`, `resetKbIpc`, `resetRequirementsIpc`, `resetSpecTicketsIpc` (AC-2)
  - files: test/main/workspaceSwitch.test.ts, src/main/ipc/fs.ipc.ts, src/main/ipc/git.ipc.ts, src/main/ipc/kb.ipc.ts, src/main/ipc/requirements.ipc.ts, src/main/ipc/specTickets.ipc.ts
  - verify: `npx vitest run test/main/workspaceSwitch.test.ts` passes, including "reset IPC caches answer from the new workspace"
- [x] **T-4** Write the failing storyboards test for a reconfigure onto another workspace; make it pass (AC-5)
  - files: test/main/storyboards.ipc.test.ts, src/main/ipc/storyboards.ipc.ts
  - verify: `npx vitest run test/main/storyboards.ipc.test.ts` passes, including "reconfigure on another workspace lists its storyboards (DC-0002)"
- [x] **T-5** Update the workspaces IPC tests (switched instead of relaunch, same workspace, failing switch, list after switch), then replace `relaunch` with `switched` in `workspaces:select` (AC-1, AC-4, AC-6, AC-7, AC-8)
  - files: test/main/workspaces.ipc.test.ts, src/main/ipc/workspaces.ipc.ts
  - verify: `npx vitest run test/main/workspaces.ipc.test.ts` passes, including "select saves the workspace and switches without relaunching (DC-0002)", "selecting the current workspace does nothing (DC-0002)", "a failing switch is logged and still resolves ok (DC-0002)" and "after a switch the list marks the new workspace current (DC-0002)"
- [x] **T-6** Wire `switchWorkspace()` in the main process: projectWatchPaths helper, the switch steps with reload last, `nextAssistantKb` in the settings callback (AC-1, AC-2, AC-3, AC-4, AC-5)
  - files: src/main/index.ts
  - verify: `npm run typecheck` passes and `src/main/index.ts` no longer calls `app.relaunch`
- [x] **T-7** Update the switcher wording test, then the confirmation texts in `WorkspaceSwitcher` (AC-4)
  - files: test/renderer/WorkspaceSwitcher.test.tsx, src/renderer/components/layout/WorkspaceSwitcher.tsx
  - verify: `npx vitest run test/renderer/WorkspaceSwitcher.test.tsx` passes
- [x] **T-8** Update the README "Workspace selector" paragraph (AC-4)
  - files: README.md
  - verify: README says the switch reloads the window without restarting, that view state resets, and that a Settings root change applies at the next start
- [x] **T-9** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8)
  - files: none
  - verify: `node specs/tools/spec.mjs verify DC-0002` exits 0

- [x] **T-10** Write the failing AI tool-cache test, then key `toolsFor` and the KB chat's local tool set on the assistant's KB instance (AC-5)
  - files: test/main/ai.ipc.test.ts, src/main/ipc/ai.ipc.ts
  - verify: `npx vitest run test/main/ai.ipc.test.ts` passes, including "the tool sets follow the assistant KB after a workspace switch (DC-0002)"
- [x] **T-11** Move the switch step list into `switchSteps(targets)` and test its order; `reload` without a window throws so it is logged (AC-4, AC-8)
  - files: test/main/workspaceSwitch.test.ts, src/main/workspaceSwitch.ts, src/main/index.ts
  - verify: `npx vitest run test/main/workspaceSwitch.test.ts` passes, including "moves every part to the new workspace, then reloads the page once, last", and `npm run typecheck` passes
- [x] **T-12** Close the switcher panel on a successful switch; update the stale `workspaces.select` doc comment (AC-4)
  - files: test/renderer/WorkspaceSwitcher.test.tsx, src/renderer/components/layout/WorkspaceSwitcher.tsx, src/shared/types/ipc.ts
  - verify: `npx vitest run test/renderer/WorkspaceSwitcher.test.tsx` passes
- [x] **T-13** Re-run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8)
  - files: none
  - verify: `node specs/tools/spec.mjs verify DC-0002` exits 0

## Notes

<!-- Optional: sequencing constraints, tasks added during implementation and why. -->
- T-4 needed no production change: `storyboards.reconfigure` already rebuilds its runtime when the
  workspace root changes (`runtimeKey`); the new test pins that behaviour for the switch.
- T-10 to T-13 were added after the independent review in verify: the AI assistant's cached tool
  sets kept the old workspace's KB (blocking, AC-5); the real step list was untested (major, AC-4);
  the panel could hang after a failed reload and a doc comment still said "relaunches" (minor).
