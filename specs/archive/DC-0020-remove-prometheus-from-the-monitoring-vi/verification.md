# Verification — DC-0020: Remove Prometheus from the Monitoring view

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Panels show the query API's values through `metricsUrl` | `test/main/MonitorService.test.ts` (promqlStatBarsAndRange_fromStubbedApi), `test/renderer/monitor-store.test.ts` (panel results are kept as the poll returned them), in evidence/developer-cockpit-2.log | PASS |
| AC-2 | `prometheusUrl` is reported with its replacement | `test/shared/projectConfig.test.ts` (prometheusUrl_reportedAsRenamed) | PASS |
| AC-3 | A scrape panel or a service `metricsUrl` is reported as removed, by entry | `test/shared/projectConfig.test.ts` (scrapeSourceAndServiceMetricsUrl_reportedAsRemoved) | PASS |
| AC-4 | An unreachable query API gives an error per panel, checks stay | `test/main/MonitorService.test.ts` (unreachableQueryApi_errorOnEachPanel_checksStillReturned) | PASS |
| AC-5 | No "prometheus" outside `specs/` but the migration message and its test | `test/main/noRemovedMetricsSource.test.ts` | PASS |

## Goal Assessment

The cockpit half of the goal is met: the Monitoring tab has no scrape source, no Prometheus text parser
and no setting of that name. Its tiles are PromQL queries against a query API, for the OMS its Mimir.

- The goal says "from everywhere". The endpoints and libraries of the OMS services are SPEC-0168 in the
  oms repository, which also commits the matching `cockpit.yaml`.
- Kept on purpose: the panel kind `promql`, the name of the query language.
- Not observed: the tiles with live values. Mimir did not answer while the machine was overloaded. The
  values are proven against a stub API only.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | no project name in `src/`; `test/main/noProjectSpecifics.test.ts` passes |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | PASS | the view only sends GET queries |
| P-03 | The renderer reaches the system only through preload IPC | PASS | the renderer change is types, wording and the store's reducer |
| P-04 | External commands run without a shell, with validated arguments | N/A | no external command is touched |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | a failed query is a panel error (AC-4 test) |
| P-06 | Settings and contracts evolve compatibly | EXCEPTION | declared in the design and approved: old settings are rejected with a message naming the replacement |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | see the table above |
| P-08 | Simplicity and dependencies | PASS | one parser and one branch removed, no dependency added; one timer fix outside the goal, recorded in design.md |
| P-09 | Documentation follows behaviour | PASS | README, example, spec pages and diagram changed; `test/docs` passes |

## Reviews

| Review | Ran | Findings |
|---|---|---|
| code-review | yes | 1 |
| security-review | n/a: no security-relevant path is changed | 0 |
| acceptance-review | yes | 4 |

| Finding | Source | What | Resolution | Notes |
|---|---|---|---|---|
| F-1 | code-review | A file with an old key falls back to the defaults as a whole | rejected | the approved P-06 exception, listed under the design's risks; the message names the replacement |
| F-2 | acceptance-review | A scrape panel also reports its missing `query` | rejected | AC-3 is met: the entry and the removal are named first; hiding the second line needs a special case for a removed kind |
| F-3 | acceptance-review | The compiled main process was older than the change | fixed | the cockpit was restarted with `npm run dev`, which rebuilt `dist/` on 2026-12-26 at 19:43 |
| F-4 | acceptance-review | `dist/shared/prometheusParser.js` stays behind as old build output | rejected | git-ignored output that nothing imports; no build step cleans `dist/`, which is older than this ticket. Follow-up below |
| F-5 | acceptance-review | verification.md followed the older template | fixed | this file has the `## Reviews` section |

## Automated Evidence

`spec verify` of 2026-12-27 07:48 UTC: **pass**, policy errors: 0, warnings: 0. Module
developer-cockpit. Test files: 168 passed (168). Tests: 1174 passed | 4 skipped (1178).

| Command | Exit | Time |
|---|---|---|
| `npm run typecheck` | 0 | 39 s |
| `npm test` | 0 | 205 s |

Earlier runs failed on tests outside this change:

- 2026-12-26, two runs: `StoryboardStepEditor.test.tsx` and `StoryboardAiMenu.test.tsx` missed a 1 s wait for
  a lazily loaded editor while the machine was overloaded. Both pass alone, on this tree and on `HEAD`.
- 2026-12-27, one run: all tests passed, but the Settings view's "Saved!" timer fired after its test file had
  ended. Fixed here (see design.md).

## Follow-ups

- `StoryboardStepEditor.test.tsx` and `StoryboardAiMenu.test.tsx` should load the lazy editor before their
  first test, so a busy machine does not fail them.

- `npm run build` does not clean `dist/`, so compiled copies of deleted files stay and would be packaged.

## Verdict

Verdict: GOAL MET
