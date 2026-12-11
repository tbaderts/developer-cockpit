# Verification — DC-0007: Fix references to deleted design documents

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests are in `test/docs/docReferences.test.ts`. The file ran in the latest `spec verify` with
3/3 passing (`evidence/developer-cockpit-2.log`, line 742).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Every `spec/<name>.md` reference names an existing file | `#the repository's references to spec/ documents resolve`: no "does not exist" finding over more than 300 scanned files, and at least 13 references seen. Before the fix it reported `CiProvider.ts:5` (`spec/08-extension-points.md`) and `specs/README.md:97` (`spec/03-features.md`). | PASS |
| AC-2 | Every `§N` is a numbered heading of its file | Same test, no "has no section" finding. The 11 storyboard references use §5.1, §6, §7.1, §7.3, §7.5, §8, §9 and §10, all headings of `spec/06-storyboards.md`. | PASS |
| AC-3 | No "source-spec" in the scanned files | Same test. Before the fix it reported 11 `src` files and `test/renderer/storyboard-fixtures.ts:11`. | PASS |
| AC-4 | The scanner reports a missing file, a missing section and source-spec, with file and line | `#the scanner reports a missing file, a missing section and source-spec, with file and line`: exactly three findings on lines 1–3 of the sample, and none for the string literal on line 4. | PASS |
| AC-5 | `CiProvider.ts` and the 11 storyboard files point at the current documents | `#the storyboard and CI comments point at the current documents` | PASS |

## Goal Assessment

The Goal asks for two things:

- point `CiProvider.ts` at the current document;
- make sure no source comment refers to a `spec/` file that no longer exists.

Both are done. The new test keeps them true: it fails on any future `spec/<name>.md` reference to a
missing file or section, in the comments of code files and in the scanned Markdown.

Going a little beyond the Goal, as the approved proposal assumed, the eleven "source-spec §N"
pointers now name the matching sections of `spec/06-storyboards.md`. "source-spec" was SPEC-0014's
requirements file, which is not in this repository.

The Goal also says the same stale sentence is fixed in the engine's source in oms. This
repository's copy of `specs/README.md` is fixed. It is not an engine file: `install` never
overwrites it and `install --check` ignores it. The engine's own `oms/specs/README.md:97` is the
oms repository's to change. It is not changed here and is listed under Follow-ups, as the proposal
deferred.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | Comments now point at this repository's documents rather than a file in the oms archive. `noProjectSpecifics.test.ts` passed in the run. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | Comments only. |
| P-03 | The renderer reaches the system only through preload IPC | N/A | Comments only. |
| P-04 | External commands run without a shell, with validated arguments | N/A | Comments only. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | Comments only. |
| P-06 | Settings and contracts evolve compatibly | N/A | No settings or contract change. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | `docReferences.test.ts` was written first and was red on exactly the 14 stale references (T-1), then green. |
| P-08 | Simplicity and dependencies | PASS | One test file, no dependency. Every source edit changes one line (`git diff --numstat`: 1/1 per file; 2/2 for `CiProvider.ts` after the review fix), and line endings are unchanged. |
| P-09 | Documentation follows behaviour | PASS | Code-to-doc pointers resolve and are now checked. `docs-check` still exits 0. |

## Independent Review

The spec-reviewer agent concluded the goal was MET, with all five ACs proven and all policies PASS.

- **Section numbers checked by hand:** the reviewer read each re-pointed section of
  `spec/06-storyboards.md` and confirmed it describes what its comment is about. For example,
  `ids.ts` → §5.1 holds the slug rule, `labels.ts` → §5.1 says labels are derived from the order,
  `checkStoryboards.ts` → §10 holds the content gate, and `LinkIndexService.ts` → §7.1 is its row
  in the services table.
- **Nothing missed:** a repository-wide grep for other reference forms found nothing the scanner
  misses today.

| # | Finding | Resolution |
|---|---|---|
| 1 | minor: `CiProvider.ts` still called itself "the pipeline half of the planned `SCMAdapter`", a concept the current docs no longer describe | Fixed: now "the seam for other CI providers (spec/02-architecture.md, services table)". |
| 2 | minor: the comment-only heuristic does not read same-line block comments after code, block-comment lines without `*`, or `.yml`/`.yaml` files; named sections are not checked | `.yml`/`.yaml` are now scanned. The remaining limits are written in the test's header, as the design's Risks accepted. The reviewer confirmed no real reference is unchecked today. |
| 3 | gate: verification.md incomplete | Completed here. |

## Automated Evidence

`evidence/last-run.json`:

- Ran 2026-12-11T12:32:30Z, after the review fixes, for module `developer-cockpit`, with result `pass`.
- Policy check: PASS.
- `npm run typecheck`: exit 0 after 14 s (`evidence/developer-cockpit-1.log`).
- `npm test`: exit 0 after 106 s (`evidence/developer-cockpit-2.log`). 142 test files passed and 1 was skipped; 928 tests passed and 16 were skipped; the perf suite passed 1 of 1.

`node scripts/docs-check/docs-check.mjs` reported `docs-check: 0 error(s)`.

## Follow-ups

- oms: in the engine's source `oms/specs/README.md:97`, replace `spec/03-features.md §1` with
  `spec/03-views.md` (Spec Tickets), so new installs get the right pointer.

## Verdict

Verdict: GOAL MET
