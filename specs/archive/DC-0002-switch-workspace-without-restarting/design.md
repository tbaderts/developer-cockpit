# Design — DC-0002: Switch workspace without restarting

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `src/main/ipc/workspaces.ipc.ts` (SPEC-0086): `workspaces:select` validates the target (string,
  not pinned by `COCKPIT_WORKSPACE_ROOT`, listed, available), saves it with
  `ConfigService.saveWorkspace(root, workspaces)` and calls `deps.relaunch()`, which `index.ts`
  implements as `app.relaunch(); app.exit(0)`.
- `ConfigService.getConfig()` / `getWorkspaceRoot()` / `getProject()` already follow the saved root
  on the next call (memoised on the user config object; `ProjectConfigService` reads
  `<root>/cockpit.yaml` by path). Channels that read the config per call follow a switch already:
  docker, kubernetes, monitor, apiExplorer, specs (cached on config identity), ai.
- What binds to the root and does **not** follow:
  - module-level singletons built on first use: `fsService` (`fs.ipc.ts`), `gitService`
    (`git.ipc.ts`), `kbService` (`kb.ipc.ts`), `reqService` (`requirements.ipc.ts`),
    `specTicketsService` (`specTickets.ipc.ts`);
  - `WatcherService`, constructed in `initServices()` with the root and project paths;
  - the AI assistant's `KbService` (`aiKb` in `index.ts`), rebuilt today only on a settings save;
  - the storyboard runtime: `storyboards.reconfigure(config)` rebuilds it when `runtimeKey(config)`
    (root, KB root, spec paths) changes;
  - `setKbBundlePrefix(...)` and `createApplicationMenu(project.links)`, set at start and on a
    `cockpit.yaml` change;
  - the renderer's zustand stores, loaded per view.
- Renderer: `WorkspaceSwitcher.tsx` confirms with "Switch to X? The cockpit restarts." /
  "Switch and restart" and relies on the relaunch after `{ ok: true }`.
- Closest examples: the settings-save callback in `index.ts` (`registerConfigIpc(..., onSaved)`)
  that already re-targets the watcher's extra paths, storyboards, KB prefix and AI KB; tests in
  `test/main/workspaces.ipc.test.ts`, `test/main/WatcherService.test.ts`,
  `test/renderer/WorkspaceSwitcher.test.tsx`.

## Approach

```mermaid
sequenceDiagram
  participant R as WorkspaceSwitcher
  participant W as workspaces.ipc
  participant C as ConfigService
  participant S as switchWorkspace (index.ts)
  R->>W: workspaces:select(B)
  W->>W: validate (pinned / listed / available / same)
  W->>C: saveWorkspace(B)
  W->>S: switched()
  S->>S: reset caches, retarget watcher, AI KB, storyboards, KB prefix, menu
  S->>R: webContents.reload()
  W-->>R: { ok: true }
```

Main process:
1. **Cache resets.** Each of `fs.ipc.ts`, `git.ipc.ts`, `kb.ipc.ts`, `requirements.ipc.ts`,
   `specTickets.ipc.ts` exports a `reset…()` that sets its singleton to `null` (`resetFsIpc`,
   `resetGitIpc`, `resetKbIpc`, `resetRequirementsIpc`, `resetSpecTicketsIpc`). The next call
   builds the service on the current root, as on first use.
2. **Watcher.** `WatcherService.retarget(workspaceRoot, projectPaths)`: closes the current chokidar
   watcher and its timers (as `stop()`), stores the new root and paths, and starts again if it was
   running (if `start()` has not run yet, the deferred start uses the new values). Path listeners
   (`onPath`) and extra paths are kept; `index.ts` then sets the extra paths for the new config.
3. **New module `src/main/workspaceSwitch.ts`:**
   - `runSwitchSteps(steps: { name: string; run: () => void | Promise<void> }[], log = console.warn)`:
     runs every step in order; a step that throws or rejects is logged
     `[workspaces] <name> failed after the switch: <message>` and the next step runs. Never throws.
   - `nextAssistantKb(current: KbService | null, kbPath, additionalRoots): KbService | null` →
     a new (unscanned) `KbService` when `searchPath` differs from `current`'s, else `null`; used
     by the settings callback and the switch (replaces the inline check in `index.ts`).
4. **`workspaces.ipc.ts`:** dep `relaunch` replaced by `switched: () => Promise<void>`. After the
   existing validation, if the target is the current root (`same(entry.path, getWorkspaceRoot())`)
   return `{ ok: true }` without saving (AC-6). Otherwise save (failure → `save_failed`, unchanged),
   then `await deps.switched()` inside try/catch (a rejection is logged `[workspaces]` and still
   returns `{ ok: true }`, since the choice is saved) (AC-1, AC-7, AC-8).
5. **`index.ts` `switchWorkspace()`** (passed as `switched`): `runSwitchSteps` with, in order:
   `caches` (the five resets), `watcher` (`retarget(root, projectPaths(config))` +
   `setExtraPaths(extraWatchPaths(config))`), `storyboards` (`reconfigure(config)`), `assistant KB`
   (`nextAssistantKb` → assign + scan, scan errors logged), `KB prefix` (`setKbBundlePrefix`),
   `menu` (`createApplicationMenu(project.links)`), and last `reload`
   (`mainWindow?.webContents.reload()`). The project-path list now built in `initServices` moves to
   a `projectWatchPaths(config, project)` helper used by both. The step list itself is built by
   `switchSteps(targets)` in `workspaceSwitch.ts` so its order is testable; `index.ts` only binds
   each target. The `reload` target throws when there is no window, so AC-8 logs it.
6. **`ai.ipc.ts` (added in verify, review finding):** the cached AI tool sets hold the `KbService`
   they were built with. `toolsFor` also keys its cache on the `deps.kb()` instance, and the KB
   chat's local tool set is rebuilt when that instance changes (a knowledge-server set stays keyed
   on its URL). Replacing `aiKb` in the switch (or on a KB root change in Settings) thus moves the
   assistant's search to the new KB on the next run.

Renderer: `WorkspaceSwitcher` texts become "Switch to X? The view reloads on it." and "Switch"; the
success comment says the page reloads. After the reload the status bar calls `workspaces:list`,
which marks B as current (AC-4).

What-Changes mapping: no restart → steps 1–5; wording → renderer; same workspace → step 4; no
breaking change → result type unchanged.

## Contract Changes

None to IPC shapes: `workspaces:select` keeps `WorkspaceSelectResult`. Internal TypeScript changes:

```ts
// workspaces.ipc.ts
export interface WorkspacesIpcDeps {
  configService: ConfigService;
  execFile?: unknown;
  /** Rebinds the main process to the saved workspace and reloads the page (DC-0002). */
  switched: () => Promise<void>;
}

// WatcherService
retarget(workspaceRoot: string, projectPaths: string[]): void;

// workspaceSwitch.ts
export interface SwitchStep { name: string; run: () => void | Promise<void> }
export function runSwitchSteps(steps: SwitchStep[], log?: (line: string) => void): Promise<void>;
export function nextAssistantKb(current: KbService | null, kbPath: string, roots: KbRoot[]): KbService | null;

// fs/git/kb/requirements/specTickets .ipc.ts
export function resetFsIpc(): void; // … one per module
```

## Data & Persistence

None — settings are saved exactly as today (`general.workspaceRoot`, `general.workspaces`); nothing
new is stored.

## Events & Messaging

None — the WebSocket event server keeps running across a switch; the reloaded page reconnects to
it as on start. File-change events after the switch come from the retargeted watcher.

## Domain, State & Orchestration

`workspaces:select` order: invalid → `invalid`; pinned → `pinned`; not listed → `invalid`;
unavailable → `unavailable`; same as current → `{ ok: true }` (no save, no switch); save fails →
`save_failed` (no switch); else switch steps (best effort) → `{ ok: true }`. The pinned check stays
first among the workspace checks, as today, because `COCKPIT_WORKSPACE_ROOT` overrides the saved
root in `getConfig()` and a switch would not take effect.

## Alternatives & Decisions

- **Decision — reload the page instead of resetting renderer stores.** Alternative: a
  `workspace-changed` event that every store handles. Rejected: a dozen stores and view-local states
  would each need a reset, and one missed store shows data from the old workspace. A page reload is
  one call, keeps the main process (and `npm run dev`) alive, and in dev reloads from the running
  Vite server. Approved in the proposal.
- **Decision — reset the cached singletons rather than make every channel build per call.**
  Alternative: build the service per call or cache on config identity (as `specs.ipc.ts`). Rejected:
  `KbService` scans the whole knowledge base; a per-call build is slow, and identity caching would
  also rescan on every unrelated settings change. Explicit resets on a switch are cheap and local.
- **Decision — best-effort steps.** Alternative: roll back to A when a step fails. Rejected: the
  save already happened and most steps cannot be undone meaningfully; a logged failure plus a working
  page on B (with a restart as the user's fallback) is more useful than a half rollback.
- **Decision — `retarget` on the existing `WatcherService`** rather than a new instance, so the
  `onPath` listeners registered in `registerAllIpc` (storyboards, `cockpit.yaml` reaction) stay.
- No new dependency, no build change.

## Risks & Mitigations

- **A forgotten workspace-bound cache** shows A's data after the switch. Mitigation: the Context
  list above comes from grepping `src/main/ipc` for module-level state; AC-2's test covers each reset
  channel; the page reload removes all renderer state.
- **Work in flight for A** (AI chat, spec CLI run) finishes after the switch; its answer reaches a
  reloaded page that no longer waits for it. Accepted (out of scope).
- **Chokidar close is async**: a late event from A could fire during retarget. `retarget` awaits
  nothing but clears the debounce timers; events for A's paths after the switch are not expected
  because the watcher is closed. AC-3's test checks A's changes are not broadcast.
- **Reload while a dialog is open** (save dialog for storyboards): the reload closes the page; the
  main-process dialog is modal to the window and returns cancelled. Low impact.

## Test Strategy

| AC | Level (unit / web-mvc / integration / e2e) | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (node) | test/main/workspaces.ipc.test.ts#"select saves the workspace and switches without relaunching (DC-0002)" | `{ ok: true }`, saved root B, `switched` called once; no relaunch dep exists |
| AC-2 | integration (node) | test/main/workspaceSwitch.test.ts#"reset IPC caches answer from the new workspace" | after save to B + resets: `kb:getBases`, `fs:readDir`, `specTickets:list`, `requirements:getCapabilities` and `git:getStatus` answer from B |
| AC-3 | integration (node) | test/main/WatcherService.test.ts#"retarget watches the new workspace and no longer the old one (DC-0002)" | change in B broadcast; change in A not |
| AC-4 | unit (node) | test/main/workspaceSwitch.test.ts#"runs every step in order and reloads last" | `reload` step runs once, after the others |
| AC-4 | unit (node) | test/main/workspaces.ipc.test.ts#"after a switch the list marks the new workspace current (DC-0002)" | `workspaces:list` → B `current: true` |
| AC-4 | unit (jsdom) | test/renderer/WorkspaceSwitcher.test.tsx#"shows each workspace with its repo and switches after confirming (SPEC-0086 AC-6)" (updated) | confirmation says the view reloads, button "Switch", no restart wording |
| AC-5 | unit (node) | test/main/workspaceSwitch.test.ts#"the assistant KB is rebuilt on the new workspace" | `nextAssistantKb` returns a KbService that finds B's document, `null` when unchanged |
| AC-5 | unit (node) | test/main/ai.ipc.test.ts#"the tool sets follow the assistant KB after a workspace switch (DC-0002)" | `ai:run` and `ai:kbChat` reuse their tools for the same KB and rebuild them with B's KB after the switch |
| AC-4 | unit (node) | test/main/workspaceSwitch.test.ts#"moves every part to the new workspace, then reloads the page once, last" | the production `switchSteps` list moves every part, then `reload` once, last |
| AC-5 | unit (node) | test/main/storyboards.ipc.test.ts#"reconfigure on another workspace lists its storyboards (DC-0002)" | after `reconfigure(configB)`, the storyboard list comes from B |
| AC-6 | unit (node) | test/main/workspaces.ipc.test.ts#"selecting the current workspace does nothing (DC-0002)" | `{ ok: true }`, settings file unchanged, `switched` not called |
| AC-7 | unit (node) | test/main/workspaces.ipc.test.ts existing pinned / not listed / unavailable / save-failed tests, updated to assert `switched` not called | refusals unchanged, nothing switched |
| AC-8 | unit (node) | test/main/workspaceSwitch.test.ts#"a failing step is logged and the rest still run" and test/main/workspaces.ipc.test.ts#"a failing switch is logged and still resolves ok (DC-0002)" | `[workspaces]` log, later steps and reload run, `{ ok: true }` |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | no project names; roots come from settings and `cockpit.yaml` |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | no infrastructure view changes; the switch only changes the cockpit's own settings, as today, after a UI confirmation |
| P-03 | The renderer reaches the system only through preload IPC | comply | renderer still calls `window.cockpit.workspaces.select`; reload is triggered from main |
| P-04 | External commands run without a shell, with validated arguments | comply | no new command; the target path is validated against the listed entries as today |
| P-05 | IPC handlers resolve to typed results and never throw | comply | `workspaces:select` catches a failing switch, logs `[workspaces]`, resolves `WorkspaceSelectResult`; steps are best effort |
| P-06 | Settings and contracts evolve compatibly | comply | no settings or IPC shape changes; `WorkspacesIpcDeps` is internal |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | every AC mapped above to vitest tests written before the code |
| P-08 | Simplicity and dependencies | comply | no dependency; resets and one small module instead of an event system |
| P-09 | Documentation follows behaviour | comply | README "Workspace selector" paragraph updated |

## Knowledge Base Updates

- `README.md`, "Workspace selector": picking a workspace saves it and switches the running cockpit
  (services, file watching, KB, storyboards) and reloads the window; open documents and selections
  reset; `COCKPIT_WORKSPACE_ROOT` still pins it; changing the root in Settings applies at the next
  start.
