# Verification — DC-0001: Show per-bundle knowledge base health

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests below ran and passed in the latest `spec verify` (`evidence/developer-cockpit-2.log`:
129 files / 823 tests passed, 16 skipped, none of them DC-0001 tests) and in a verbose re-run of the
three test files (38 passed, 1 skipped: the pre-existing host-only SPEC-0061 KbService test).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Selector lists both bases and nested folders, main base selected | `test/renderer/KbHealthPanel.test.tsx#lists each knowledge base and its nested folders in the scope selector` (exact option list incl. `— domain/model`, selected value, first stats request) | PASS |
| AC-2 | Additional root's stats count only its documents | `test/main/KbService.test.ts#getScopeStats counts the documents of an additional root` (openwiki 3 docs, index.md/log.md left out, main base excludes openwiki); `test/main/kb.ipc.test.ts#kb:getScopeStats returns the counts, and ok false for an unknown or invalid scope` | PASS |
| AC-3 | Folder scope: findings, summary counts and stats limited to the folder (subfolders included) | `test/main/KbService.test.ts#getScopeStats of a folder includes its subfolders and not a same-prefix sibling`; `test/renderer/KbHealthPanel.test.tsx#a folder scope lists only its findings and counts` (includes `domain/model/fill.md`, excludes `domain-old/…`, `ui/…` and the root file; Errors 2 / Warnings 2; `root` entry lists only the root file) | PASS |
| AC-4 | Requirement and review-age stats only for the whole main base | `test/renderer/KbHealthPanel.test.tsx#requirement and review-age stats show only for the whole main base` | PASS |
| AC-5 | Additional base: stats, "not checked" note, no findings | `test/renderer/KbHealthPanel.test.tsx#an additional base shows its stats and says it is not checked` | PASS |
| AC-6 | Checker `rules` help shown under the group; nothing without it | `test/renderer/KbHealthPanel.test.tsx#shows the checker's rule help, and nothing without it` | PASS |
| AC-7 | Groups with more than 10 findings collapsed, expand on click; 10 expanded | `test/renderer/KbHealthPanel.test.tsx#collapses a rule group with more than 10 findings` | PASS |
| AC-8 | Selected folder gone after re-check → whole base | `test/renderer/KbHealthPanel.test.tsx#falls back to the whole base when the selected folder disappears` | PASS |
| AC-9 | Checker fails → error shown, scope stats still shown | `test/renderer/KbHealthPanel.test.tsx#shows the checker error and still the scope stats` | PASS |

## Goal Assessment

Goal: "it should show a per bundle statistics and let me select the bundle or folder. also, it shows
an error and a ton of warnings that I'm not sure how to fix".

- **Per-bundle statistics and bundle/folder selection**: met. Every knowledge base (main root and
  additional roots) and each of its folders can be selected; documents, types, statuses and folders
  are counted for the selection, and findings follow it (AC-1 – AC-5, AC-8).
- **Not knowing how to fix the error and warnings**: partly met in the cockpit, by design. The
  findings can now be narrowed to one folder and long groups are collapsed, which makes the 176
  `OMS-DRIFT` warnings workable folder by folder; and the panel shows a rule's description and fix
  as soon as the checker supplies them (AC-6, AC-7). The fix texts themselves belong to the project
  that owns the rules (P-01 keeps them out of the cockpit), so on the oms knowledge base no help text
  appears until the oms `okf-check` emits `rules`. This was stated in the approved proposal
  (Out of scope, Open Questions) and is listed under Follow-ups. In this session the requester's
  concrete findings were also explained, and the `OMS-SRC` error in the oms knowledge base was fixed
  directly (ADR-006 sources), outside this ticket.

The gap is known, approved and tracked; it is not a material gap against the agreed scope.

## Policy Review

Reviewed against the diff of the files changed for DC-0001 (`src/shared/types/kb.ts`,
`src/shared/types/ipc.ts`, `src/main/preload.ts`, `src/main/services/KbService.ts`,
`src/main/ipc/kb.ipc.ts`, `src/renderer/views/knowledge-base/KbHealthPanel.tsx`, `README.md`, tests).

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | no rule codes or project names in `src/`; rule help comes from the checker's report; `noProjectSpecifics` test passed in `npm test` |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | PASS | the panel only reads; the existing index fix is unchanged |
| P-03 | The renderer reaches the system only through preload IPC | PASS | `kb:getScopeStats` via `preload.ts`, typed in `ipc.ts`; no Node imports in the panel; auto rule R02 passed |
| P-04 | External commands run without a shell, with validated arguments | PASS | no new command; the scope argument is validated in the handler and never becomes a command argument |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | `kb:getScopeStats` returns `KbScopeStatsResult`, validates input, catches and logs `[kb] …` (tested: `kb:getScopeStats logs and returns ok false when scanning fails`); the panel keeps the stats when the checker fails (AC-9) |
| P-06 | Settings and contracts evolve compatibly | PASS | new types, one new channel, optional `KbHealthReport.rules`; no settings or `cockpit.yaml` changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | every AC mapped to passing tests; each test was seen failing before its implementation (tasks.md Notes); review follow-up tests added (T-11) |
| P-08 | Simplicity and dependencies | PASS | no new dependency; native `<select>`; counts from the existing scan |
| P-09 | Documentation follows behaviour | PASS | README "### Knowledge base health": scope, per-scope stats, additional roots not checked, collapsed groups, the `rules` report field and its shape |

## Independent Review

The spec-reviewer agent judged the goal met, on condition that `spec verify` was rerun. Its findings
and how each was resolved:

1. [major] Latest evidence was a failing run (`SpecTicketsService.perf.test.ts`, 5.2 s > 1 s, not
   DC-0001 code, run while the machine was loaded) → **fixed**: the test passes alone; `spec verify`
   re-run and passed (`evidence/last-run.json`, result `pass`).
2. [major] Stale-response guard untested → **fixed** (T-11): test
   `a slow answer for an earlier scope does not replace the current scope's stats`.
3. [minor] Guard keyed by scope only; previous scope's stats shown briefly after a change →
   **fixed** (T-11): request counter, stats stored with their scope key and shown only for it;
   recorded in design.md Alternatives & Decisions.
4. [minor] Findings filter's subfolder, root and same-prefix branches untested → **fixed** (T-11):
   the AC-3 panel test now covers all three.
5. [minor] Handler's error path untested → **fixed** (T-11):
   `kb:getScopeStats logs and returns ok false when scanning fails`.
6. [minor] Bases are matched by name; an additional root named like the main root is ambiguous →
   **deferred**: the same ambiguity exists in SPEC-0083's `getBases`; listed under Follow-ups.

Goal gap noted by the reviewer (rule help needs the oms checker to emit `rules`) → filed under
Follow-ups; explicitly out of scope in the approved proposal.

## Automated Evidence

`evidence/last-run.json`: ran 2026-12-01T19:56:27Z, result `pass`, module `developer-cockpit`.
- Policy check (changes since main, merge-base ae647ab0): PASS, no errors or warnings.
- `npm run typecheck`: exit 0 (13 s, `evidence/developer-cockpit-1.log`).
- `npm test`: exit 0 (76 s, `evidence/developer-cockpit-2.log`; 823 passed, 16 skipped).

## Follow-ups

- **oms repository**: make `tools/okf-check` emit `rules` (`description`, `fix`) in its `--json`
  report, so the Health panel shows how to fix `OMS-DRIFT`, `OMS-SRC`, `OMS-DEPRECATED` and the other
  rules.
- **oms repository**: `OMS-REQ` requires requirements in `capabilities/functional-requirements/`
  even when deprecated, while `OMS-DEPRECATED` asks to move them to `archive/`; exempt `archive/`
  from `OMS-REQ` so FR-034 can be archived.
- **cockpit**: reject or disambiguate an additional root whose name equals the main root's folder
  name (affects `getBases` and the Health panel's scope).

## Verdict

Verdict: GOAL MET
