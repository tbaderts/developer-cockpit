# Verification — DC-0008: Send or remove the unused event types

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests are in `test/main/eventContract.test.ts`, 4 of 4 passing
(`evidence/developer-cockpit-2.log`, line 771).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | `EventType` no longer has the three types | "EventType declares no unused types": 14 types declared, including `file:changed`; none of the three | PASS |
| AC-2 | Every declared type has a sender in `src/` | "the event contract holds for the repository": no `no sender` finding. Before the change it reported `no sender:` for all three (red run in T-1) | PASS |
| AC-3 | The events table lists exactly the declared types, and the doc doesn't name the three | "the event contract holds for the repository": no `not declared` or `not in table` finding, and the table contains `file:changed`. "the architecture document matches the declared types" passes | PASS |
| AC-4 | The checker reports orphan types by name | "the checker reports a type without a sender and an undeclared table row": exactly `no sender: x:unsent`, `not declared: y:ghost`, `not in table: x:unsent`. A quoted name in a comment is not counted as a member | PASS |
| AC-5 | Typecheck and tests pass | `npm run typecheck` exit 0, `npm test` exit 0: 932 passed, 16 skipped (`evidence/last-run.json`; log lines 2094–2095) | PASS |

## Goal Assessment

The goal was to send the three unused types or remove them, together with their listeners, and to
make `spec/02-architecture.md` match. They are removed:
- `events.ts` diff: 0 lines added, 3 removed.
- The Events section now says each declared type has a sender in the table.

There were no listeners to remove. The ticket assumed some views listened, but a search before the
proposal found none, and the reviewer confirmed this (see below). The proposal said so, and it was
approved.

Left out on purpose: new live refreshes, such as Git Overview after a commit. A later ticket can
add a type together with its sender. The new test makes sure that type gets a sender and a table
row.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | Generic type names were removed; nothing project-specific was added. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view or infrastructure action changed. |
| P-03 | The renderer reaches the system only through preload IPC | PASS | The WebSocket is unchanged: still a broadcast with no client-to-server messages. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No external commands. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC handler changed. |
| P-06 | Settings and contracts evolve compatibly | PASS | Three members were removed from an internal union that nothing sent or received. Typecheck passes, so no code used them. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | The test was written first and ran red on the three types and the document sentence, then turned green after T-2 and T-3. Every AC maps to a passing test above. |
| P-08 | Simplicity and dependencies | PASS | A 3-line deletion, one sentence and one test file. No dependencies were added (`package.json` is unchanged by this ticket). |
| P-09 | Documentation follows behaviour | PASS | `spec/02-architecture.md` was updated in the same ticket, and `docs-check` reports 0 errors. |

## Independent Review

The spec-reviewer agent found the goal MET, with every AC proven and every policy PASS or N/A, and nothing blocking.

Its checks:
- **References:** apart from this ticket's test, no file in the repository names the three types. At HEAD they appeared only in `events.ts:5-7` and `spec/02-architecture.md:118`. No listener existed. `ApiExplorerView` subscribes to `'*'` but filters on `file:`, and the loop in `kbChat.ts` registers only the five `ai:*` types.
- **Parsers:** it ran temporary experiments, then reverted them and confirmed the files' sha1 matched. The test failed in each case:
  - adding `'foo:bar'` to `EventType` gave `no sender: foo:bar` and `not in table: foo:bar`;
  - deleting the Events table, or renaming its heading, failed the `file:changed` assertion.
- **Senders:** each of the 11 remaining types has a sender in `src/main/`.

| # | Finding | Resolution |
|---|---|---|
| 1 | minor: AC-2 says the test searches `src/` and skips listener calls, but it searches only `src/main/` | Kept as designed (design, Decisions). Every type is sent from the main process, and `src/renderer` only listens apart from the event bus's local `connection:status`, which `server.ts` also sends. So `src/main/` is part of `src/`, and limiting the search to it gives the same result without detecting listeners. The AC's wording is broader than the test; the outcome it asks for (every declared type has a sender) is proven. |
| 2 | minor: the header comment names only comments and IPC channels as sources of a false pass, but any quoted occurrence under `src/main` counts | Fixed: the header now says "any quoted occurrence under src/main", with `kb:search` as an example. |
| 3 | minor: `declaredTypes` assumes an inline union of literals, so a union of named aliases would silently lose members | Fixed: the AC-1 test now also asserts that the union holds nothing but string literals (`unionRest(...) === ''`), and that the helper reports an alias. |
| 4 | gate: verification.md incomplete | Completed here. |

## Automated Evidence

- Ran 2026-12-11T13:59:54Z, after the review fixes (`evidence/last-run.json`), for the module developer-cockpit.
- `npm run typecheck`: exit 0 after 14 s.
- `npm test`: exit 0 after 86 s. 143 test files passed and 1 was skipped; 932 tests passed and 16
  were skipped. `eventContract.test.ts` ran 4 tests.
- Policy check: PASS.
- `node scripts/docs-check/docs-check.mjs`: 0 errors (T-3).

## Follow-ups

None.

## Verdict

Verdict: GOAL MET
