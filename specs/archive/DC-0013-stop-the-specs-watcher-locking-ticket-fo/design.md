# Design — DC-0013: Stop the specs watcher locking ticket folders

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `src/main/services/WatcherService.ts` watches `specs/changes`, `specs/archive` and the project's paths
  with one chokidar 4 instance. chokidar calls `fs.watch` on every folder, so each `<ticket>` and
  `<ticket>/evidence` has an open handle. On Windows that blocks renaming the ticket folder.
- Every event goes through `debouncedEmit`: path listeners, `specs:tickets-changed` (one per burst) and
  `file:*` (debounced per path).
- `fs.watch(dir, { recursive: true })` is native on Windows and macOS: one handle on `dir` covers the
  tree. On Linux it is missing in Node 18 (checked on this machine: `ERR_FEATURE_UNAVAILABLE_ON_PLATFORM`)
  and, in later versions, emulated with one watcher per folder. Linux does not lock watched folders.
- The app runs on Electron 34, CI on Node 22 on Windows.

## Approach

A new class, `src/main/services/TicketFoldersWatcher.ts`, watches the ticket folders. `WatcherService`
owns one next to its chokidar instance and feeds its events into the unchanged `debouncedEmit`.

```mermaid
flowchart LR
  T[TicketFoldersWatcher<br/>specs/changes, specs/archive] --> E[debouncedEmit]
  C[chokidar<br/>project and extra paths] --> E
  E --> L[path listeners]
  E --> W[WebSocket events]
```

- **Windows and macOS**: one `fs.watch(<root>/specs, { recursive: true })`. Paths outside `changes/`
  and `archive/` are dropped. An event `rename` becomes `add`, `addDir` or `unlink`, depending on what is
  on disk now; `change` on a folder is dropped. An event without a file name (Windows reports an
  overflow that way) counts as a change in `specs/changes`, so the views re-read.
- **Other platforms**: chokidar on `<root>/specs`, ignoring everything in it except `changes` and
  `archive`.
- **`specs` missing, or removed later**: watch the workspace root, without its subfolders, until
  `specs` appears; then open the watcher above and report one change, since tickets may already be
  there. An `error` event, or the
  removal of `specs`, closes the watcher; it opens again after 1 s, with a pause that doubles up to 60 s
  while that keeps failing.
- **The project's chokidar** ignores `specs/changes`, `specs/archive` and everything below, so
  `watch: [specs]` or `watch: [.]` cannot bring the handles back. Those paths are reported by the
  ticket watcher alone, so nothing is reported twice.
- `stop()` and `retarget()` close both.

## Contract Changes

None — no IPC, event or settings shape changes. The constructor of `WatcherService` gains an optional
last parameter, `{ platform, watch }`, for tests.

## Data & Persistence

None — the watcher only reads.

## Events & Messaging

`specs:tickets-changed` and `file:*` keep their payload and debounce. On Windows and macOS the `kind` of
a removed ticket subfolder is `unlink` instead of `unlinkDir`, because the folder is gone when the event
arrives; both map to `file:deleted`.

## Domain, State & Orchestration

None — errors are logged as `[watcher] …` and never thrown; a failure leaves the views on manual
refresh.

## Alternatives & Decisions

- **D-1: one native recursive handle on Windows and macOS.** Rejected:
  - *chokidar with `usePolling`*: no handles, but it checks every file in the archive again and again;
  - *closing the watcher around an archive*: the rename is started by another process, usually in a
    terminal, that the cockpit does not know about;
  - *another watcher package* (`@parcel/watcher`): a native dependency for one folder (P-08).
- **D-2: chokidar stays on Linux.** Recursive `fs.watch` is not native there, and there is no lock to
  avoid.
- **D-3: watch `specs`, not `changes` and `archive` separately.** One handle, and folders created
  later are covered. `specs` itself is never renamed by the workflow.

## Risks & Mitigations

- *The fix cannot be proven on this Linux machine.* On Linux, the tests run the Windows branch with a
  fake `fs.watch` and check which folders are opened. The rename tests run everywhere and prove the fix
  in the Windows CI job. `verification.md` will state which evidence is from where.
- *Windows reports duplicate events.* The existing debounce merges them.
- *The recursive watch also sees `specs/tools` and others.* They are dropped before any work is done.

## Test Strategy

Main-process tests with real folders, in `test/main/WatcherService.tickets.test.ts` unless named
otherwise.

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | main | "a ticket folder with evidence can be renamed while watched" | First `renameSync` succeeds; meaningful on Windows (CI) |
| AC-2 | main, real CLI | "spec archive and spec withdraw succeed while watched" | Exit 0, folders in the archive |
| AC-3 | main | "holds no handle below the ticket folders" | `platform` win32 and darwin with a recording `watch`: only `specs`, recursive; chokidar's `getWatched()` has nothing below `changes` or `archive`, with `watch: [specs]` too |
| AC-4 | main | "reports create, change, delete and archive once per burst", existing `WatcherService.test.ts` test, and "maps native events" with the fake `watch` | Events within 2 s, one per burst |
| AC-5 | main | "starts without specs and picks it up later", "picks up a new archive folder" | Event within 2 s; no throw |
| AC-6 | main | "stop and retarget silence the old workspace" | No event from the old root |
| AC-7 | main | existing `WatcherService.test.ts` "watchesConfiguredPaths", "watches project paths and the extra template paths" | Unchanged behaviour |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | Only the workflow's own `specs/` layout, already known to the watcher |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view of an external system |
| P-03 | The renderer reaches the system only through preload IPC | n/a | Main process only |
| P-04 | External commands run without a shell, with validated arguments | n/a | Runs no command |
| P-05 | IPC handlers resolve to typed results and never throw | comply | No IPC change; watcher errors are logged, not thrown |
| P-06 | Settings and contracts evolve compatibly | comply | No settings or type change; `watch` in `cockpit.yaml` keeps its meaning |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Test Strategy table; tests come first in the plan |
| P-08 | Simplicity and dependencies | comply | No dependency; built-in `fs.watch` (D-1) |
| P-09 | Documentation follows behaviour | comply | `spec/02-architecture.md`, `spec/03-views.md` |

## Knowledge Base Updates

- `spec/02-architecture.md`: the `WatcherService` row and the new class.
- `spec/03-views.md`: Live updates: ticket folders are watched without locking them.
