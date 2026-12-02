# Proposal — DC-0002: Switch workspace without restarting

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The workspace selector in the status bar (SPEC-0086) switches repositories by saving the choice and
relaunching the whole app (`app.relaunch(); app.exit(0)` in `src/main/index.ts`), because several
main-process services bind to the workspace root when they are first used or when the app starts:
the file watcher, the cached `KbService`, `FsService`, `GitService`, `RequirementsService`,
`SpecTicketsService`, the AI assistant's knowledge base and the storyboard runtime.

In development this is harmful: the cockpit runs under `npm run dev`, and `app.exit(0)` ends the
Electron process that the dev script started, so the dev session dies and has to be started again
by hand. Even in a packaged build, a full restart is slow and loses the window state. The requester
wants a switch that keeps the cockpit running.

Doing nothing keeps every workspace switch a restart, and in dev a manual `npm run dev` each time.

## What Changes

- Selecting a workspace in the status-bar selector **no longer restarts or exits** the app. The main
  process stays up: it saves the choice, rebinds the workspace-bound services to the new root
  (cached services, file watcher, AI knowledge base, storyboards, knowledge-base path prefix,
  Help menu links), then reloads the window's page so every view starts fresh on the new workspace.
- The confirmation in the selector no longer says the cockpit restarts ("Switch" instead of
  "Switch and restart").
- Selecting the workspace that is already open does nothing (no save, no rebind, no reload).
- No **BREAKING** changes: the `workspaces:select` result type is unchanged; `code` gains no values.

## Scope

### In scope

- In-process workspace switch from the status-bar selector: services, file watcher, AI KB,
  storyboards, menu links, then a page reload.
- Selector wording; README "Workspace selector" paragraph.

### Out of scope

- Changing the workspace root in Settings (that path still applies at the next start, as today);
  a follow-up can route it through the same switch.
- Keeping view state (open documents, selections) across a switch: the page reload resets it.
- Cancelling work still running in the main process for the old workspace (an AI chat or spec CLI
  run started before the switch finishes in the background; its result goes to a reloaded page).
- `COCKPIT_WORKSPACE_ROOT`: a pinned workspace still cannot be switched.

## Acceptance Criteria

- **AC-1** — Given the cockpit is open on workspace A and B is a listed, available workspace, when B
  is selected, then `workspaces:select` resolves `{ ok: true }`, B is saved as the workspace, and the
  app is neither relaunched nor exited.
- **AC-2** — Given a switch from A to B, when the knowledge base, file explorer, Git, requirements
  and spec ticket channels are called afterwards, then they answer from B (e.g. `kb:getBases` lists
  B's knowledge base, `specTickets:list` lists B's tickets, `fs:readDir` reads B's root).
- **AC-3** — Given a switch from A to B, when a watched file in B changes, then its change event is
  broadcast; when a file in A changes, then no event is broadcast.
- **AC-4** — Given a switch from A to B, when it completes, then the window's page is reloaded once,
  and afterwards the status-bar selector shows B as the current workspace.
- **AC-5** — Given a switch from A to B, when the AI assistant searches the knowledge base or the
  storyboards are listed, then they use B's knowledge base and storyboard roots.
- **AC-6** — Given A is the current workspace, when A is selected again, then `{ ok: true }` is
  returned and nothing is saved, rebound or reloaded.
- **AC-7** — Given the switch is refused (workspace pinned by `COCKPIT_WORKSPACE_ROOT`, not listed,
  folder missing) or the settings cannot be saved, when B is selected, then the result is
  `{ ok: false, code, message }` as today, and the services, the watcher and the page stay on A.
- **AC-8** — Given rebinding one part fails after the save (e.g. the watcher cannot start on B),
  when B is selected, then the failure is logged with a `[workspaces]` prefix, the other parts are
  still rebound, the page still reloads on B, and the call resolves rather than rejects.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none; IPC `workspaces:select` result type unchanged |
| Data (tables, migrations) | none; settings are saved as today (`general.workspaceRoot`, `general.workspaces`) |
| Events / Kafka topics | none; the WebSocket event server keeps running across a switch |
| Consumers (oms-ui, downstream) | none |
| Knowledge base | README.md "Workspace selector" paragraph (no restart; page reload; view state resets) |

## Open Questions

- [resolved] Reload the page, or reset every renderer store in place? → assumption: reload the page
  (`webContents.reload()`). It keeps the process (and `npm run dev`) alive, and guarantees no view
  keeps data from the old workspace; resetting each store by hand is large and easy to get wrong.
  A page reload in dev reloads from the Vite dev server, which keeps running.
- [resolved] Should the Settings workspace root change switch live too? → assumption: not in this
  ticket (see Out of scope); it is a cheap follow-up once the switch exists.
- [resolved] What if rebinding partly fails? → assumption: best effort per part, logged, and the
  switch still completes (AC-8); a restart remains the user's fallback.
