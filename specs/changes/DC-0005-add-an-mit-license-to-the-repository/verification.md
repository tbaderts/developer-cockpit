# Verification — DC-0005: Add an MIT license to the repository

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

Both test files ran in the latest `spec verify` and passed (`evidence/developer-cockpit-2.log`):

- `✓ test/docs/docsCheck.test.ts (15 tests)` at line 284;
- `✓ test/docs/license.test.ts (4 tests)` at line 749.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | `LICENSE` is the standard MIT text with `Copyright (c) 2026 Toni Badertscher` | `test/docs/license.test.ts#LICENSE is the standard MIT text with the project's copyright line` compares the normalised file with the canonical text held in the test. | PASS |
| AC-2 | `package.json` `license` is `MIT` | `license.test.ts#package.json and its lock declare MIT` checks `package.json` and `package-lock.json` `packages[""]`. | PASS |
| AC-3 | `electron-builder.yml` `copyright` has the same holder and year | `license.test.ts#the installer carries the same copyright as LICENSE` parses the YAML and compares it with line 3 of `LICENSE`. | PASS |
| AC-4 | README has a `## License` section linking `LICENSE`; the check exits 0 | `license.test.ts#the README License section links LICENSE`, and `docsCheck.test.ts#the repository passes docs-check`, which asserts no findings, `License` in `readme.sections`, `sectionLinks.License === 'LICENSE'` and `required` containing `LICENSE`. `node scripts/docs-check/docs-check.mjs` → `docs-check: 0 error(s)`. | PASS |
| AC-5 | A fixture without the section or the file gives a named finding and exit 1 | `docsCheck.test.ts#SECTIONS and MISSING report a missing License section, link or file` covers three cases. No section gives `README.md [SECTIONS]` with "## License". A section without the link gives `[SECTIONS]` with "does not link LICENSE". No `LICENSE` file gives `LICENSE [MISSING]`, with a message naming `LICENSE`, plus `README.md [LINKS]`. The CLI exits 1 in all three cases. The fixture README is written with CRLF endings, as a Windows CI checkout gives it. The test was red before the check changed (T-2). | PASS |

## Goal Assessment

The Goal asks for licensing information in three repositories under a very open, permissive
licence such as MIT. For developer-cockpit this is done, and in a form that tools recognise:

- a standard MIT `LICENSE` file, which GitHub's licence detection reads;
- the SPDX `license` field in `package.json`;
- the copyright in the installer metadata;
- a README section and a badge.

The documentation check now keeps the licence section and file from disappearing.

The oms and knowledge-server repositories are not covered here, as the approved proposal scoped:
each has its own spec workflow. They remain open parts of the Goal, listed under Follow-ups.

Two checks were not done:

- **GitHub's licence detection:** whether the sidebar shows "MIT license" can only be seen after a
  push. Not checked.
- **Installer metadata:** whether the copyright appears in the installer's file properties would
  need `npm run package`, which wasn't run. The value is in `electron-builder.yml` (AC-3).

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | No `src/` change. The holder's name appears only in licence metadata. `noProjectSpecifics.test.ts` passed (log line 724). |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view change. |
| P-03 | The renderer reaches the system only through preload IPC | N/A | No renderer change. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No command execution added. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | N/A | No settings or contract change. The new docs-check config keys are optional, and the check handles their absence (`?? {}`, `?? []`). |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Every AC maps to a passing test. `license.test.ts` (T-1) and the License fixture test (T-2) were red before the files and the check change. |
| P-08 | Simplicity and dependencies | PASS | No dependency change. `package-lock.json` gained only the root `license` line: npm's own lock regeneration also re-added unrelated optional wasm entries, so I applied the one line by hand. |
| P-09 | Documentation follows behaviour | PASS | The README states the licence, and `scripts/docs-check/README.md` and the script's header document the new `required` and `readme.sectionLinks` behaviour. |

## Independent Review

The spec-reviewer agent confirmed the following:

- the `LICENSE` text matches the standard MIT text word for word;
- AC-1 to AC-4 are proven;
- every policy is PASS or N/A.

Its first verdict was NOT MET because of one blocking finding:

| # | Finding | Resolution |
|---|---|---|
| 1 | blocking: the missing-section case removed `## License` with an LF-only pattern. The CI jobs run on `windows-latest`, where the checkout has CRLF endings, so the pattern would not match and the test would fail in CI. | Fixed after `spec reopen` to implement. The test now writes the fixture README with CRLF and uses a CRLF-tolerant pattern. With the old pattern against the CRLF fixture, the test fails exactly as predicted (`expected [] to deeply equal [ 'README.md [SECTIONS]' ]`); with the new one it passes. |
| 2 | minor: exit 1 was asserted only for the missing-file case | Fixed: asserted for all three cases. |
| 3 | minor: unrelated keys in `docs-check.config.json` were reformatted | Fixed: the file now differs from the committed version only by `License`, `sectionLinks` and `required`. |
| 4 | minor: the missing-file case did not check that the message names the file | Fixed: it now asserts that the message contains `LICENSE`. |
| 5 | info: `verification.md` was still the template | Completed here. |

The reviewer's goal gap is the same as the one under Goal Assessment: the oms and knowledge-server
repositories each need their own ticket. That is a follow-up, not a defect of this ticket.

## Automated Evidence

`evidence/last-run.json`:

- Ran 2026-12-11T11:58:42Z, after the review fixes, for module `developer-cockpit`, with result `pass`.
- Policy check: PASS, no errors.
- `npm run typecheck`: exit 0 after 26 s (`evidence/developer-cockpit-1.log`).
- `npm test`: exit 0 after 126 s (`evidence/developer-cockpit-2.log`). 140 test files passed and 1 was skipped; 920 tests passed and 16 were skipped; the perf suite passed 1 of 1.

## Follow-ups

- Add the same MIT licence to the oms and knowledge-server repositories, each through its own
  ticket there. This is the rest of the Goal.
- A third-party notices file for the dependencies bundled into the installer, before the app is
  distributed as one.
- After the push, check that GitHub shows "MIT license" in the repository sidebar.
- Add a `.gitattributes` (for example `* text=auto eol=lf`) so line endings are the same on every
  checkout. The reviewer suggested it; it is out of this ticket's scope.

## Verdict

Verdict: GOAL MET
