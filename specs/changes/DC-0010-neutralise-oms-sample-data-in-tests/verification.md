# Verification — DC-0010: Neutralise OMS sample data in tests

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

The tests ran in the latest `spec verify` (`evidence/developer-cockpit-2.log`):

| Test file | Tests | Log line |
|---|---|---|
| `test/main/noProjectSpecifics.test.ts` | 8 | 582 |
| `test/main/SpecsService.contracts.test.ts` | 3 | 739 |
| `test/main/svgSafety.test.ts` | 13 | 771 |
| `test/main/spec-cli-draft.test.ts` | 3 | 358 |

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | No OMS names or order-management terms outside the allow-list in `src/ test/ e2e/ scripts/` | `noProjectSpecifics.test.ts` › "the repository has no OMS sample data outside the allow-list": no hits over more than 300 files. It ran red with 562 hits after T-1 and was green after T-5. With the wider term list (T-7) it ran red again with 195 hits, and was green after T-8 | PASS |
| AC-2 | A stale allowance fails the test | "a stale allowance is reported" (unit). The repository test also reports no stale entries. During T-4, the accidental rename of `omsCoreUrl` showed up as `stale: test/main/ConfigService.test.ts /omsCoreUrl/` until it was reverted | PASS |
| AC-3 | The checker reports names and terms with file and line, and skips allowed lines | "sampleDataHits reports names and terms with file and line, and skips allowed lines": exactly `x.ts:1` (`oms-core`) and `x.ts:2` (`venue`). It also pins what the term list catches (including the second-pass trading terms such as `UNACK`, `buy-gold-mobile`, `exchange-simulator`, "Spot FX trade" and "FIX gateways") and what it leaves alone ("order", "fill", "ordered state", "checkout", "payment provider", "an exchange whose answer is empty", "supermarket") | PASS |
| AC-4 | The host tests are gone, and each has coverage | "no host-repository tests remain (DC-0010)": `omsSampleConfig.test.ts` is absent, and no `hostHas(` argument names OMS. The covering tests named in design.md (Context) all pass. The one gap is closed by `SpecsService.contracts.test.ts` › "parses domain entities from the fixture contracts (DC-0010)". The svg presentation-attribute assertion now sits in "accepts fragment references and data:image URLs" | PASS |
| AC-5 | The spec-ticket and CLI snapshot tests pass with the neutral fixture | `spec-cli-draft.test.ts` (3 tests, including "outputs without --draft match the pre-change snapshots") and the `SpecTicketsService*` tests pass. `git diff test/main/__snapshots__` shows 5 lines in 5 files, each `oms-knowledge-base` → `shop-knowledge-base` and nothing else (checked by script in T-3) | PASS |
| AC-6 | Typecheck and tests pass; the passing count drops by at most the removed host tests | `npm run typecheck` exit 0, and `npm test` exit 0: 947 passed, 6 skipped (log line 2090). Before the ticket (DC-0009's run) it was 942 passed and 16 skipped. Passing went up by 5 (four guard tests and the `parseEntities` test); skipped went down by 10 (the removed host tests, all skipped here). The second pass added no tests: per-file counts match the first verify run. | PASS |
| AC-7 | The e2e storyboard specs pass | `npm run test:e2e` on 2026-12-11, run again after the second pass, exit 0, 6 passed: `connection`, `smoke`, `storyboards.authoring` › "wizard to export round trip", `storyboards.export` › "pdf export" and "html export from the reader", `storyboards.lazy` | PASS |

## Goal Assessment

The goal was project-neutral sample data in the test fixtures and e2e seeds, with no OMS leftovers
outside the intended pointers. What was done:
- Every test, fixture, e2e seed and the spec-toolkit fixture now uses one Acme Shop sample project:
  `shop-api`, `shop-web`, `shop-contracts`, `shop-knowledge-base`, the `checkout` storyboard,
  customer and payment-provider lanes, carts and notifications.
- The host tests that checked the OMS repository's own content are gone, and the one behaviour they
  alone covered (`parseEntities`) now has a fixture test.
- The guard keeps it that way across `src/`, `test/`, `e2e/` and `scripts/`. Its allow-list has
  nine entries, each with a reason: the guard itself, three other guards that forbid OMS names,
  docs-check's forbidden list, one history pointer, the DC-0006 GUID pin, the real legacy setting
  `omsCoreUrl`, and the copied engine code.

The independent review found that the first pass stopped at the letter of the term list.
- The main storyboard example was still a gold trade routed to a market lane, and the
  half-renamed version no longer made sense.
- The OMS order states (`UNACK`, `LIVE`, `FILLED`, `PendingCancel`), the exchange actors and
  containers, a blotter, spot FX trades and FIX gateways were still there.

The ticket went back to design for a second pass (design.md, Approach 2, second table):
- The example is now a coherent checkout story: fill a cart, confirm it, request the payment, and
  the payment is confirmed.
- The states, actors and samples are shop ones.
- The term list now also flags those trading samples.

Generic words that a shop also uses ("order", "fill") remain, as the proposal scoped.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | This ticket's purpose. The project-neutral guard now also covers tests, e2e and scripts. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view behaviour changed. |
| P-03 | The renderer reaches the system only through preload IPC | N/A | No renderer code changed; the two `src/` edits are comments. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No commands added. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC handler changed. |
| P-06 | Settings and contracts evolve compatibly | N/A | No settings or contracts changed. The legacy-key test keeps the real key `omsCoreUrl` (allowed). |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | The guard was written first and ran red: 562 hits, and the host-test check failed. It went green task by task. Every AC maps to a passing test or, for AC-7, a recorded e2e run. |
| P-08 | Simplicity and dependencies | PASS | No dependencies (`package.json` is unchanged by this ticket). The replacement scripts stayed in the session scratchpad. The guard reuses the existing patterns. |
| P-09 | Documentation follows behaviour | PASS | No user-visible behaviour changed. `spec/` already used the Acme Shop examples, and `docs-check` reports 0 errors. |

## Independent Review

spec-reviewer agent, two passes on 2026-12-11.

**First pass: GOAL NOT MET.** The letter of the term list was met, but trading sample data with
no "oms" in it remained:
- a gold-buying story routed to a market lane;
- the OMS order states;
- the exchange actors and containers;
- a blotter, spot FX trades and FIX gateways.

There were also minor findings: three guard allowances missing from the design, a fixture rule
glob that no longer matched two renamed modules, a wrong covering-test citation, and a stale
comment. All were addressed by reopening to design for a second pass (T-7 to T-11).

**Second pass: GOAL MET.** The reviewer re-checked AC-1 to AC-7 as proven and the policies as
PASS or N/A, and confirmed all five earlier findings fixed. Its new findings:
1. *Fixed.* The re-sorted names made the catalogue sort untested. The reviewer replaced the
   `.sort` in `StoryboardService.ts` with `.slice()` and 523 main/shared tests still passed.
   - The docs-root fixture domain is now `assistance`, so the scan finds stories out of sorted
     order.
   - The same experiment now fails `StoryboardService.scan.test.ts`, 1 failed (re-run here, then
     restored and byte-compared).
   - `SHIPPED --> CLOSED` moved to the top of the LinkIndexService state diagram.
2. *Fixed.* The fixture comment no longer gives SPEC-0014 as the source of the renamed story.
3. *Accepted, note only.* A "Quotes" capability ("RFQ.") and a Kafka `broker` container remain.
   Both are generic under the approved scope.

## Automated Evidence

- Ran 2026-12-11T15:23:35Z, after the second pass and the review fixes (`evidence/last-run.json`), for the module developer-cockpit.
- `npm run typecheck`: exit 0 after 14 s.
- `npm test`: exit 0 after 93 s. 146 test files passed; 947 tests passed and 6 were skipped.
- Policy check: 0 errors, 0 warnings (scope: changes since main).
- `node scripts/docs-check/docs-check.mjs`: 0 errors.
- `npm run test:e2e` (run by hand, not part of `spec verify`): build ✓, then Playwright reported
  6 passed in 34.8 s (first pass) and 32.5 s (after the second pass).

## Follow-ups

- The live workflow templates in `specs/templates/` (engine files) still use OMS examples, such as
  "traders, ops, downstream systems", "event in order_events" and `oms-core` paths. They come from
  the engine in the oms repository and are out of scope here (proposal, Out of scope). The engine's
  templates should get project-neutral examples there.

## Verdict

Verdict: GOAL MET
