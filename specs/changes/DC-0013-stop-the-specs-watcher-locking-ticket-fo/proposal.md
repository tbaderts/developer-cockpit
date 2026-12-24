# Proposal — DC-0013: Stop the specs watcher locking ticket folders

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

On Windows, `spec archive` and `spec withdraw` fail with `EPERM` while the cockpit is running, so it
has to be closed first. On 2026-12-01 all 63 archives failed that way. Both commands rename the
ticket folder from `specs/changes` to `specs/archive`. The cockpit's `WatcherService` uses chokidar,
which opens a watch handle on **every** folder below the paths it watches, including each
`<ticket>` and `<ticket>/evidence`. Windows refuses to rename a folder while a handle is open on
a folder inside it.

The engine side (oms SPEC-0162) only made the failure harmless: the command changes nothing and
says which folder is held. The cause is in the cockpit. It also affects the cockpit itself: its own
**Withdraw…** button runs the same rename. If we do nothing, everyone on Windows keeps closing the
tool that is meant to stay open.

## What Changes

- The cockpit no longer holds a handle on any folder below `specs/changes` or `specs/archive`, so
  tickets can be archived, withdrawn, renamed or deleted while it is open.
- The ticket views refresh live as before, also for tickets that are created, archived or withdrawn.
- This also holds when another watched path covers the ticket folders, such as a `watch: [specs]`
  entry in `cockpit.yaml`.

## Scope

### In scope

- How `WatcherService` watches the ticket folders, a regression test that does the real rename on
  Windows, and the architecture documentation.

### Out of scope

- Other watched folders (knowledge bases, contracts, storyboards). They have the same trait, but
  nothing in the workflow renames folders there.
- Retrying the rename in the engine.
- Locks held by other programs: editors, terminals inside the folder, virus scanners.
- Archiving from the cockpit; `spec archive` stays in the terminal.

## Acceptance Criteria

- **AC-1** — Given a running watcher on a workspace with a ticket that has an `evidence` folder, when
  the ticket folder is renamed from `specs/changes` to `specs/archive`, then the rename succeeds at
  the first attempt. This runs on Windows in CI, where it fails with today's watcher.
- **AC-2** — Given a running watcher, when `spec archive` and `spec withdraw` are run for two
  tickets, then both exit 0 and the folders are in `specs/archive`.
- **AC-3** — Given a running watcher on Windows or macOS, when its watch handles are inspected, then
  none is on a folder below `specs/changes` or `specs/archive`, also when `cockpit.yaml` lists
  `specs` under `watch`.
- **AC-4** — Given a running watcher, when a file in a ticket folder is created, changed or deleted,
  or a ticket folder is moved to the archive, then one `specs:tickets-changed` event per burst is
  broadcast within 2 seconds.
- **AC-5** — Given a workspace where `specs/archive`, or `specs` itself, does not exist when the
  watcher starts, when it is created later and a ticket is written into it, then
  `specs:tickets-changed` is broadcast within 2 seconds, and starting does not fail.
- **AC-6** — Given the workspace is switched or the watcher is stopped, when a ticket in the old
  workspace changes, then no event is broadcast for it.
- **AC-7** — Given a watched path outside the ticket folders, such as a knowledge-base file or
  `cockpit.yaml`, when it changes, then `file:changed` is broadcast as before.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None |
| Data (tables, migrations) | None |
| Events / Kafka topics | None. `specs:tickets-changed` and `file:*` keep their shapes and debounce. |
| Consumers (oms-ui, downstream) | None. Users on Windows no longer close the cockpit to archive. |
| Knowledge base | `spec/02-architecture.md` (`WatcherService`), `spec/03-views.md` (Live updates) if the described behaviour changes |

## Open Questions

- [resolved] Can this be proven on the development machine? It runs Linux, which never refuses such a
  rename. → AC-1 and AC-2 run on every platform but only prove the fix on Windows, which is what CI
  uses. AC-3 is the check that shows the cause is gone without a Windows machine. Until CI has run
  on Windows, the verification will say so.
- [resolved] Is a new dependency needed? → Assumption: no; the design will confirm it (P-08).
