# Verification — DC-0011: Offer request changes next to Approve

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output.

## Acceptance Criteria Results

All tests below are in the passing run in `evidence/developer-cockpit-2.log`.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Offered only while awaiting | `TicketActions.test.tsx` "request changes is offered only while awaiting" (with the state a blocked ticket really has) | PASS |
| AC-2 | Feedback required, one action sent | `TicketActions.test.tsx` "request changes needs feedback and sends one action" | PASS |
| AC-3 | Stage goes back with the exact feedback | `SpecTicketsService.actions.test.ts` "request-changes sends the stage back with the feedback" (real CLI) | PASS |
| AC-4 | Refusals write nothing | `SpecTicketsService.actions.test.ts` "request-changes refuses without writing" (not awaiting, blocked, empty, no git user) | PASS |
| AC-5 | Badge names the awaiting stage, not red | `StageBadge.test.tsx`, `TicketTable.test.tsx` "names the stage awaiting approval in the row", `TicketSwitcher.test.tsx` "options name the stage awaiting approval", `TicketDetail.test.tsx` "the header names the awaiting stage once…" | PASS |
| AC-6 | Changes requested shown; older engines load | `StageBadge.test.tsx`, `TicketDetail.test.tsx` "the header names the awaiting stage once…", `SpecTicketsService.test.ts` "tickets without the newer fields load" | PASS |
| AC-7 | Waits for unsaved edits | `DocumentEditor.guards.test.tsx` "Request changes waits for unsaved edits" | PASS |
| AC-8 | Signal level attention | `signals.test.ts` "classify" | PASS |

## Goal Assessment

Met. A design review now shows as *design · awaiting approval* in amber instead of a red *blocked*, in
the table, the switcher and the ticket. **Request changes…** with a feedback text sits next to
**Approve…**, and the feedback stays visible until the stage is submitted again. Tickets that were
blocked for a review before the engine changed stay red, as the proposal says. The change was tested
through the test suite; it was not clicked through in the running app.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | The guard allows one more reworded comment in the verbatim engine copy |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No infrastructure view |
| P-03 | The renderer reaches the system only through preload IPC | PASS |  |
| P-04 | External commands run without a shell, with validated arguments | PASS | Feedback is one `execFile` argument |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | Refusals are results |
| P-06 | Settings and contracts evolve compatibly | PASS | Optional field |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Tests were red before the code, also for the review fixes |
| P-08 | Simplicity and dependencies | PASS | No dependency |
| P-09 | Documentation follows behaviour | PASS | `spec/03-views.md`, `spec/04-data-model.md` |

## Independent Review

Two rounds by the spec-reviewer agent.

- **Blocking, fixed:** both buttons were offered on a ticket that was blocked while awaiting approval,
  because the engine keeps `awaiting`. The UI and the main process now check for *blocked*, for
  **Approve…** too; the engine itself would have accepted that approval.
- **Minor, fixed:** a refused request lost the typed feedback.
- **Minor, left:** feedback that is exactly `--by` is refused by the CLI with its usage; nothing is written.
- **Minor, left:** whether the feedback is cleared depends on the store's last result, which another
  action started in the same moment could replace. At worst the text is kept or cleared wrongly.

Second round: MET, no blocking or major findings.

## Automated Evidence

`evidence/last-run.json`, 2026-12-24 12:46 UTC, result **pass**, module developer-cockpit, policy check passed.

- `npm run typecheck` exit 0 (45 s); `npm test` exit 0 (266 s).
- 1004 tests passed and 4 were skipped (`OkfCli.test.ts`, which needs a knowledge-base checker next to the cockpit),
  plus 1 performance test passed.
- Run on Linux with Node 22.24, the major version CI uses. With Node 18, the default on this machine, 25
  AI-related tests failed before this work as well.

## Follow-ups

- `ConfigService.test.ts` compared a file time exactly and failed at random on Linux; fixed here because it
  made `spec verify` fail.
- The other text actions (note, block, withdraw, reopen) still refuse text that starts with `--`, which the
  installed engine no longer needs.

## Verdict

Verdict: GOAL MET
