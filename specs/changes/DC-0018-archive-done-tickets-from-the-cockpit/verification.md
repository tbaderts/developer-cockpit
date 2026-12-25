# Verification — DC-0018: Archive done tickets from the cockpit

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

The three test files passed in the verify run (`evidence/developer-cockpit-2.log`). That log does not
name every fast test, so the files were run again with `--reporter=verbose`: 39 of 39 passed, with
each test below listed by name.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Offered only for a done, unarchived ticket | `test/renderer/TicketActions.test.tsx` › `archive is offered only for a done ticket` | PASS |
| AC-2 | Confirmation, then exactly one action | `test/renderer/TicketActions.test.tsx` › `archive needs confirmation and sends one action` | PASS |
| AC-3 | The folder moves and the ticket is listed as archived | `test/main/SpecTicketsService.actions.test.ts` › `archive moves a done ticket to the archive` (real spec CLI) | PASS |
| AC-4 | Refusals change nothing; a malformed id does not start the CLI | `test/main/SpecTicketsService.actions.test.ts` › `archive is refused without changing the ticket` (real spec CLI) | PASS |
| AC-5 | The ticket stays open, archived and read-only; *Show archived* on | `test/renderer/specTickets-store.test.ts` › `keeps an archived ticket open by showing archived tickets`; `test/renderer/TicketActions.test.tsx` › `an archived ticket turns read-only after archiving` | PASS |
| AC-6 | A refusal leaves the ticket as it was and shows why | `test/renderer/specTickets-store.test.ts` › `a refused archive leaves the ticket as it was`; `test/renderer/TicketActions.test.tsx` › `shows why an archive was refused` | PASS |

## Goal Assessment

The goal asks for an archive button for done tickets, so that tickets can be archived from the
cockpit. A done ticket now has **Archive…** in the Spec Tickets view, and it runs the same
`spec archive` as the terminal. No gap found.

Left out on purpose, as approved in the proposal: archiving several tickets at once, a button in the
Dashboard table, undoing an archive, and the other close-out steps of the `spec-archive` skill.

Not checked: the button was not clicked in the running desktop app. The views are tested in jsdom and
the main process against the real spec CLI.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | Tickets are project files changed through the spec CLI, not an external system; the action is confirmed anyway |
| P-03 | The renderer reaches the system only through preload IPC | PASS | |
| P-04 | External commands run without a shell, with validated arguments | PASS | |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | CLI refusals are typed results. A malformed id rejects, as for every existing action; the UI cannot send one, and the store shows such an error |
| P-06 | Settings and contracts evolve compatibly | PASS | |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | The new tests failed before the code was written, except the store test for a refusal, which describes behaviour that already held |
| P-08 | Simplicity and dependencies | PASS | |
| P-09 | Documentation follows behaviour | PASS | `spec/03-views.md` updated; the README does not list the individual actions |

## Independent Review

The spec-reviewer agent judged the ticket MET, with all six criteria proven and no findings. It called
P-05 "slightly doubtful" because of the malformed id; that is existing behaviour, disclosed in the
design, and explained above. It ran while the first verify run was in progress; `src/`, `spec/` and
`test/` have not changed since.

## Automated Evidence

`evidence/last-run.json`, 2026-12-24T18:40Z, Node 22.24: **pass**. Policy check: no errors or warnings.

| Command | Exit code | Result |
|---|---|---|
| `npm run typecheck` | 0 | |
| `npm test` | 0 | 161 files; 1120 tests passed, 4 skipped, none of them in this ticket's test files |

An earlier run the same day failed with 25 tests in six files, all of them AI tests. It had used the
system's Node 18.19, which cannot `require()` the AI SDK's ES modules; the README requires Node 22 or
later. All six files pass on Node 22.24 without a code change.

`node scripts/docs-check/docs-check.mjs`: 0 errors.

## Follow-ups

None.

## Verdict

Verdict: GOAL MET
