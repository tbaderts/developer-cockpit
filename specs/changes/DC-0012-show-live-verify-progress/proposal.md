# Proposal — DC-0012: Show live verify progress

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

`spec verify` runs every affected module's build and tests, and then the agent traces the
acceptance criteria, reviews the policies, waits for the independent review and writes the
verdict. This often takes many minutes. During that time the cockpit shows a ticket at stage
*verify* and the evidence of the **previous** run, or "No verification evidence yet". The requester
cannot tell a slow test suite from a hung or killed run without opening a terminal.

The engine already records it (oms SPEC-0154, SPEC-0155) and `list --json` and `status --json`
return it as `verify`: the state (`running`, `interrupted`, `passed`, `failed`, `none`), the step
with its index and start time, every running command with its position, start time and expected
duration, the reused modules, and all commands of the run. `SpecTicketsService` drops the field.
`specs/README.md` says to follow a run with `spec status` until this ticket ships.

## What Changes

- **Ticket detail**: a **Verify progress** card in the status rail while a run or an agent step is in
  progress, or a run was interrupted. It shows:
  - the step ("Step 1 of 5 · commands", "Step 4 of 5 · independent review") with its note;
  - each running command with its position ("2 of 6"), module, elapsed time and expected duration;
  - the commands still **queued** and those already finished, with their result;
  - the last lines of the running command's log, following the file as it grows.
- **Ticket table** (Dashboard): a compact line under the stage badge, such as
  "2 of 6 · 3m12s / ~7m40s", "step 4 of 5 · independent review" or "interrupted".
- Elapsed times count up on screen without running the spec CLI every second.
- An interrupted run is named as such, with the command it stopped at, instead of appearing to run.

## Scope

### In scope

- Showing the engine's `verify` data in the detail and the table, reading the tail of the running
  log in the main process, and the documentation.

### Out of scope

- Starting, stopping or re-running a verification from the cockpit; `spec verify` stays in the
  terminal.
- Changing the engine or its `progress.json`.
- A full log viewer: search, download, logs of finished commands. The tail is for following.
- Toasts for progress. The log entries "verify run: pass/fail" already raise signals.
- A percentage or a finishing time for the whole run: the engine estimates commands, not the
  agent's steps.

## Acceptance Criteria

- **AC-1** — Given `status --json` reports a run with command 2 of 6 running, when the ticket detail
  is shown, then it names the step (1 of 5), the command, its module, its position (2 of 6), the
  elapsed time and the expected duration. Given no expected duration, then it says that there is no
  estimate.
- **AC-2** — Given a run in which commands 1 and 3 run side by side and 4 to 6 have not started,
  when the detail is shown, then both running commands are listed, and 4 to 6 are shown as queued.
- **AC-3** — Given a running command and no further CLI call or file event, when 5 seconds pass,
  then the displayed elapsed time has grown by 5 seconds (± 1), and no spec CLI process was started
  for it.
- **AC-4** — Given the agent announced `review` with a note, when the detail and the table are shown,
  then both name step 4 of 5, independent review, and the detail also shows the note.
- **AC-5** — Given a run whose process is gone, when the detail and the table are shown, then both
  read *interrupted*, the detail names the command it stopped at, and no elapsed time counts up.
- **AC-6** — Given a running command whose log grows, when the detail is open, then the new last
  lines appear within 3 seconds. At most the last 20 lines are shown, and at most 64 KB of the file
  is read each time, also for a log of 50 MB.
- **AC-7** — Given a log path from `progress.json` that is absolute, contains `..`, resolves outside
  the ticket's `evidence` folder (also through a symbolic link) or does not exist, when the tail is
  requested, then no content is returned, the call resolves with a reason, and the rest of the card
  still shows.
- **AC-8** — Given a ticket with a running verification, when the Dashboard table is shown, then its
  row shows the position, the elapsed and the expected time. Given a ticket without one, then its
  row is unchanged.
- **AC-9** — Given CLI output without `verify` (an older engine), or `verify: null`, when tickets are
  loaded, then the list and the detail load and show no progress.
- **AC-10** — Given the detail is closed or the run ends, when 5 seconds pass, then no further log
  read happens.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None. IPC types: `SpecTicketSummary` gains an optional `verify`; one new read-only channel for the log tail. |
| Data (tables, migrations) | None. Reads `evidence/*.log` of a ticket; writes nothing. |
| Events / Kafka topics | None. The existing `specs:tickets-changed` event triggers the re-read. |
| Consumers (oms-ui, downstream) | None. Repositories with an older engine show no progress. |
| Knowledge base | `spec/03-views.md` (Spec Tickets, Dashboard), `spec/04-data-model.md` (evidence files), `spec/02-architecture.md` if it lists the IPC channel, README Spec Tickets row. `specs/README.md` still says "once DC-0012 ships"; that file's source is in oms, so it is a follow-up there. |

## Open Questions

- [resolved] What does "whether the run is queued" mean? The engine has no queue of runs: `spec verify`
  starts at once. → Assumption: it means the commands of a run that wait for their turn (because of
  the concurrency limit, a shared lock or a consumed module). Please check this at approval: a queue
  of whole runs would need an engine change in oms first.
- [resolved] How long a tail? → Assumption: 20 lines, which fit the status rail. Cheap to change.
- [resolved] Does a constantly written log cause constant re-reads of the ticket list? The watcher
  reports every change under `specs/changes`, but only after 300 ms without another change, so a busy
  log delays updates instead. → AC-3 and AC-6 therefore must not depend on that event; the design
  settles how.
