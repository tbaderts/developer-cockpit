# Design — DC-0012: Show live verify progress

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `list --json` and `status --json` return `verify` (engine function `verifyProgress`): `state`, `step`,
  `stepIndex`, `stepTotal`, `stepStartedAt`, `note`, `command`, `running[]` (`index`, `total`, `module`,
  `command`, `startedAt`, `elapsedSeconds`, `expectedSeconds`, `log`) and `commands[]` with exit codes.
  `SpecTicketsService.toSummary` drops it.
- `WatcherService.emitSpecTicketsChanged` sends one event 300 ms after the **last** change under
  `specs/`. A command that writes its log constantly keeps postponing it, so a step change in
  `progress.json` may not reach the views until the log pauses.
- When a run is killed, no file changes, so no event tells the views that it was interrupted.
- `status --json` can take seconds (it runs the gate). It must not be polled quickly.

## Approach

1. **Data.** `toSummary` maps `verify` into a typed `SpecVerifyProgress`; `null` when it is absent or
   malformed. List and detail both get it.
2. **Log tail.** `SpecTicketsService.logTail(id, log)`, a new read-only channel. It finds the ticket
   folder by listing `specs/changes` (no CLI process) and accepts only `evidence/<name>.log`. It
   resolves the real path, requires it to be inside the ticket's real `evidence` folder, reads at
   most the last 64 KB, removes ANSI codes and returns the last 20 lines.
3. **Watcher.** Changes to `specs/**/evidence/*.log` no longer trigger `specs:tickets-changed`.
   `progress.json` still does, and the engine writes it at every start and end of a command.
   `file:changed` is unchanged.
4. **Interrupted runs.** While any loaded ticket is `running`, `SignalsWatcher` re-reads the tickets
   every 30 s. An interruption shows within about that time.
5. **Card.** `views/spec-tickets/VerifyProgress.tsx`, first in the status rail:
   - heading "Verify progress" with "Step 1 of 5 · commands", and the note if there is one;
   - per running command: "2 of 6 · developer-cockpit", the command, "3m12s of about 7m40s" or
     "3m12s, no estimate", and its log tail, read every 2 s while the card is mounted and the
     command runs;
   - **Queued** (not started, no exit code) and **Finished** (exit code and seconds) as compact lists;
   - *interrupted*: "Interrupted at 2 of 6 …, started 14:02. Run spec verify again.", no timer.
6. **Table.** `VerifySummary`, in the same file, is a line under the badge in `TicketTable`. With several
   running commands it shows the first and "+1".
7. **Timers.** `lib/verify-progress.ts` holds the pure functions (`isActive`, `formatDuration`,
   `summaryLine`, `queued`, `finished`); a `useNow(active)` hook ticks once a second. Elapsed time is
   now − `startedAt`; the engine runs on the same machine.

The card and the line show for `running` and `interrupted`, and for an agent step at the verify stage;
never for archived or done tickets.

## Contract Changes

IPC types only, additive:

```ts
export interface SpecVerifyCommand {
  index: number; module: string; command: string; log: string;
  expectedSeconds: number | null; exitCode: number | null; seconds: number | null;
}
export interface SpecVerifyRunning {
  index: number; total: number; module: string; command: string; log: string;
  startedAt: string | null; expectedSeconds: number | null;
}
export interface SpecVerifyProgress {
  state: 'running' | 'interrupted' | 'passed' | 'failed' | 'none';
  step: string | null; stepIndex: number | null; stepTotal: number | null; stepStartedAt: string | null;
  note: string; running: SpecVerifyRunning[]; commands: SpecVerifyCommand[];
}
interface SpecTicketSummary { verify?: SpecVerifyProgress | null }

export type SpecLogTail = { ok: true; lines: string[] } | { ok: false; message: string };
// specTickets:logTail → window.cockpit.specTickets.logTail(id: string, log: string): Promise<SpecLogTail>
```

## Data & Persistence

None — reads `evidence/*.log`, writes nothing.

## Events & Messaging

`specs:tickets-changed` is no longer sent for changes to `evidence/*.log` alone. Its subscribers
re-read ticket state, which such a log does not hold. Payload and debounce stay as they are.

## Domain, State & Orchestration

None — the engine owns the verify state; the cockpit shows it. A tail that cannot be read gives
`{ ok: false, message }`, and the card shows the message in place of the lines.

## Alternatives & Decisions

- **D-1: leave logs out of the ticket event.** Rejected: a maximum wait on the debounce, which would
  start a list and a status process every few seconds during a verification and slow down the tests
  being measured.
- **D-2: poll the tail every 2 s**, only while it is visible. Rejected: pushing log changes over the
  WebSocket, which would carry file content on a channel meant for notifications.
- **D-3: "queued" means the run's commands that have not started** (resolved in the approved
  proposal).
- **D-4: refresh every 30 s while something runs.** Rejected: reading the process id in the cockpit,
  which would copy an engine rule and read a file whose format the engine owns.
- **D-5: logs may only be named `evidence/<name>.log`.** The renderer passes a path the engine
  reported, but the main process does not trust it (P-04).

- **Changed during implementation (review):** agent steps and the policy check show their elapsed time
  too; the 30 s refresh also runs while only the open detail says *running*; the ticket store never
  replaces a detail answer with that of an older read.

## Risks & Mitigations

- *The 30 s refresh adds load during a run.* It is one list read, plus a status read if a ticket is
  open, and it stops with the run.
- *Reads overlap or answer late.* The next tail read starts only after the previous one ended, and
  an answer is dropped once the command changed or the card is gone.
- *Log text is untrusted.* It is rendered as text, never as HTML.
- *DC-0013 changes the watcher too.* It is built first; the log rule sits in the shared emit
  function, so it holds for either watcher.

## Test Strategy

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | renderer | `VerifyProgress.test.tsx` "names step, command, position and times" | All parts; "no estimate" without an expected duration |
| AC-2 | renderer | `VerifyProgress.test.tsx` "lists parallel and queued commands" | 1 and 3 running, 4 to 6 queued |
| AC-3 | renderer, fake timers | `VerifyProgress.test.tsx` "elapsed counts up without the CLI" | +5 s; no `list` or `get` call |
| AC-4 | renderer | `VerifyProgress.test.tsx`, `TicketTable.test.tsx` "agent step" | Step 4 of 5 in both; note in the detail |
| AC-5 | renderer, main | `VerifyProgress.test.tsx`, `TicketTable.test.tsx` "interrupted"; `SpecTicketsService.verify.test.ts` with the real CLI and a dead process id | State, command, no ticking |
| AC-6 | main + renderer | `SpecTicketsService.verify.test.ts` "tail of a 50 MB log reads at most 64 KB"; `VerifyProgress.test.tsx` "follows the log" | Bytes read, 20 lines; new lines within 3 s |
| AC-7 | main + renderer | `SpecTicketsService.verify.test.ts` "tail refuses paths outside evidence"; `VerifyProgress.test.tsx` "card survives a missing log" | Absolute, `..`, symbolic link, missing |
| AC-8 | renderer | `TicketTable.test.tsx` "verify line" | Position and times; row unchanged without a run |
| AC-9 | main + renderer | `SpecTicketsService.verify.test.ts` "older engine"; `VerifyProgress.test.tsx` | Loads as `null`; nothing shown |
| AC-10 | renderer, fake timers | `VerifyProgress.test.tsx` "stops reading" | No `logTail` call after unmount or the end of the run |

The watcher rule (D-1) and the 30 s refresh (D-4) get tests of their own in `WatcherService.test.ts`
and `SignalsShell.test.tsx`. The symbolic-link case is skipped where the system does not let the test
create one.

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | Module names and commands come from the engine's data |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | comply | Read-only: nothing starts or stops a run |
| P-03 | The renderer reaches the system only through preload IPC | comply | One typed preload method; no Node import in the renderer |
| P-04 | External commands run without a shell, with validated arguments | comply | No new command; id and log path are validated, the real path is checked |
| P-05 | IPC handlers resolve to typed results and never throw | comply | `logTail` resolves to a typed result; failures logged as `[spec-tickets]` |
| P-06 | Settings and contracts evolve compatibly | comply | New fields optional; older engines show no progress |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Test Strategy table; tests come first in the plan |
| P-08 | Simplicity and dependencies | comply | No dependency; plain timers and `fs` |
| P-09 | Documentation follows behaviour | comply | `spec/02`, `spec/03`, `spec/04` and the README row |

## Knowledge Base Updates

- `spec/03-views.md`: the card (Spec Tickets), the table line (Dashboard), and Live updates (logs do
  not trigger a re-read; the 30 s refresh).
- `spec/02-architecture.md`: the event table's `specs:tickets-changed` row.
- `spec/04-data-model.md`: `evidence/progress.json` and `evidence/*.log`.
- README: the Spec Tickets row.
- Follow-up in oms: `specs/README.md` says "once DC-0012 ships"; its source is there.
