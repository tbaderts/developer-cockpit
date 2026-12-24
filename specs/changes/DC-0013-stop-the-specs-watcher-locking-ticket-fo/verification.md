# Verification — DC-0013: Stop the specs watcher locking ticket folders

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output.

## Acceptance Criteria Results

All tests below are in the passing run in `evidence/developer-cockpit-2.log`.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Ticket folder can be renamed while watched | `WatcherService.tickets.test.ts` "a ticket folder with evidence can be renamed while watched" passes on Linux, where it cannot fail; **not yet run on Windows** | PARTIAL |
| AC-2 | spec archive and withdraw succeed | `WatcherService.tickets.test.ts` "spec archive and spec withdraw succeed while watched": as AC-1, **not yet run on Windows** | PARTIAL |
| AC-3 | No handle below the ticket folders | `WatcherService.tickets.test.ts` "holds no handle below the ticket folders" (win32, darwin) | PASS |
| AC-4 | One event per burst | `WatcherService.tickets.test.ts` "reports create, change, delete and archive once per burst", "maps native events"; `WatcherService.test.ts` "broadcasts specs:tickets-changed within 2s…" | PASS |
| AC-5 | Missing folders | `WatcherService.tickets.test.ts` "starts without specs and picks it up later", "picks up a new archive folder", "opens again within 2 s each time…" | PASS |
| AC-6 | Stop and switch | `WatcherService.tickets.test.ts` "stop and retarget silence the old workspace" | PASS |
| AC-7 | Other paths unchanged | `WatcherService.test.ts` "watchesConfiguredPaths", "watches project paths and the extra template paths" | PASS |

## Goal Assessment

Not proven yet. The goal is about Windows, and nothing has run on Windows. What is shown here is that the
cause is gone: with the Windows and macOS branch, the only watch handle is on `specs`, none below it.
That a rename then works on Windows is reasoned from how Windows locks folders. The `unit-tests` job in
CI runs on `windows-latest` and contains the real rename and the real CLI commands; when it is green, AC-1
and AC-2 can be set to PASS with a link to that run.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS |  |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view of an external system |
| P-03 | The renderer reaches the system only through preload IPC | N/A | Main process only |
| P-04 | External commands run without a shell, with validated arguments | N/A | Runs no command |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | Errors are logged, not thrown |
| P-06 | Settings and contracts evolve compatibly | PASS | No settings or type change |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Tests were red before the code, except the rename, which only fails on Windows |
| P-08 | Simplicity and dependencies | PASS | No dependency |
| P-09 | Documentation follows behaviour | PASS | `spec/02-architecture.md`, `spec/03-views.md` |

## Independent Review

One round by the spec-reviewer agent: MET in code, with AC-1 and AC-2 weak until Windows CI has run.

- **Minor, fixed:** the retry pause never went back to 1 s on Linux; a deleted `specs` would go unnoticed on
  newer Node versions; failed retries reported changes that had not happened; the design did not
  mention the pause.
- **Minor, left:** on Linux, if `specs` is deleted and recreated at once, live updates can stop until a
  restart. The old watcher did the same.

## Automated Evidence

`evidence/last-run.json`, 2026-12-24 13:08 UTC, result **pass**, module developer-cockpit, policy check passed.

- `npm run typecheck` exit 0 (41 s); `npm test` exit 0 (262 s).
- 1006 tests passed and 4 were skipped (`OkfCli.test.ts`, which needs a knowledge-base checker next to the cockpit),
  plus 1 performance test passed.
- Run on Linux with Node 22.24, the major version CI uses. With Node 18, the default on this machine, 25
  AI-related tests failed before this work as well.

## Follow-ups

- The ignore patterns of the project watcher (`**/node_modules/**` and others) have no effect with
  chokidar 4; suggested as a ticket of its own.

## Verdict

Verdict: GOAL NOT MET — waiting for the Windows CI run (AC-1, AC-2)
