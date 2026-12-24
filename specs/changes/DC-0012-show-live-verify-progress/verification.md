# Verification — DC-0012: Show live verify progress

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output.

## Acceptance Criteria Results

All tests below are in the passing run in `evidence/developer-cockpit-2.log`.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Step, command, position, times | `VerifyProgress.test.tsx` "names step, command, position and times"; `TicketDetail.test.tsx` "shows the verify progress with its log first in the rail…" | PASS |
| AC-2 | Parallel and queued commands | `VerifyProgress.test.tsx` "lists parallel and queued commands" | PASS |
| AC-3 | Elapsed counts up without the CLI | `VerifyProgress.test.tsx` "elapsed counts up without the CLI" | PASS |
| AC-4 | Announced agent step | `VerifyProgress.test.tsx` "shows the announced agent step with its note and time"; `TicketTable.test.tsx` "verify line…"; `SpecTicketsService.verify.test.ts` "maps the step the agent announced" | PASS |
| AC-5 | Interrupted run | `VerifyProgress.test.tsx` "an interrupted run names its command…"; `TicketTable.test.tsx` "verify line…"; `SpecTicketsService.verify.test.ts` "maps a running and an interrupted run…" (real CLI, ended process) | PASS |
| AC-6 | Log tail follows, bounded | `SpecTicketsService.verify.test.ts` "tail of a 50 MB log reads at most 64 KB…"; `VerifyProgress.test.tsx` "follows the log" | PASS |
| AC-7 | Paths outside evidence refused | `SpecTicketsService.verify.test.ts` "tail refuses paths outside evidence", "…symbolic link…" (ran, not skipped); `VerifyProgress.test.tsx` "survives a missing log…" | PASS |
| AC-8 | Table row | `TicketTable.test.tsx` "verify line…" | PASS |
| AC-9 | Older engine | `SpecTicketsService.verify.test.ts` "older engine…"; `VerifyProgress.test.tsx` "shows nothing without progress…" | PASS |
| AC-10 | Reading stops | `VerifyProgress.test.tsx` "stops reading when the run ends or the card closes"; `TicketDetail.test.tsx` "…stops reading when closed" | PASS |

## Goal Assessment

Met. The ticket detail and the table show the current step, the running command and its position, the
elapsed against the expected time, the queued commands and the tail of the running log. "Queued" means
the commands of a run that wait for their turn, as agreed in the proposal; the engine has no queue of
whole runs. Live check: while this ticket's own `spec verify` ran, the compiled service reported the right
step, command, position and start time every 14 s and read the end of the growing log. The card itself
was tested through the test suite, not clicked through in the running app.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS |  |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | PASS | Read-only |
| P-03 | The renderer reaches the system only through preload IPC | PASS | One typed preload method |
| P-04 | External commands run without a shell, with validated arguments | PASS | No new command; id, log name and real path are checked |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | `logTail` always resolves to a typed result |
| P-06 | Settings and contracts evolve compatibly | PASS | Optional fields |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Tests were red before the code, also for the review fixes |
| P-08 | Simplicity and dependencies | PASS | No dependency |
| P-09 | Documentation follows behaviour | PASS | `spec/02`, `spec/03`, `spec/04`, README |

## Independent Review

Two rounds by the spec-reviewer agent, both MET.

- **Major, fixed:** no test proved that the detail shows the card.
- **Minor, fixed:** an empty tail for a very long last line; a detail that could stay on *running*; an
  `evidence` folder that is itself a link; no stopping point for a run killed in the policy check; no
  elapsed time for agent steps; an outdated comment.
- **Second round, minor, fixed:** the new guard in the ticket store dropped good answers while newer reads
  were pending, and its use in `select` had no test. Answers are now numbered, with two more tests.
  This last fix was not reviewed again; the final `spec verify` ran after it.

## Automated Evidence

`evidence/last-run.json`, 2026-12-24 13:03 UTC, result **pass**, module developer-cockpit, policy check passed.

- `npm run typecheck` exit 0 (43 s); `npm test` exit 0 (251 s).
- 1006 tests passed and 4 were skipped (`OkfCli.test.ts`, which needs a knowledge-base checker next to the cockpit),
  plus 1 performance test passed.
- Run on Linux with Node 22.24, the major version CI uses. With Node 18, the default on this machine, 25
  AI-related tests failed before this work as well.

## Follow-ups

- oms: `specs/README.md` still says "once DC-0012 ships"; its source is in oms.

## Verdict

Verdict: GOAL MET
