# Verification — DC-0021: Give Developer Cockpit its own logo and banner

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output.

## Acceptance Criteria Results

All tests below ran and passed in evidence/developer-cockpit-2.log.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | The README opens with the new banner | `brand.test.ts`#"the README opens with the banner"; `docsCheck.test.ts`#"the repository passes docs-check" | PASS |
| AC-2 | The name is the same outlines in four files | `brand.test.ts`#"the name is the same outlines everywhere" | PASS |
| AC-3 | Titled and self-contained | `brand.test.ts`#"every logo file is titled and self-contained" | PASS |
| AC-4 | Link preview 1280 × 640 | `brand.test.ts`#"the link preview is 1280 × 640" | PASS |
| AC-5 | The configured icons exist and are large enough | `packaging.test.ts`#"the configured icons exist and are large enough"; the PNG is 1024 × 1024 | PASS |
| AC-6 | The main window gets an icon that exists, in both runs | `windowIcon.test.ts`#"finds the icon in a development run", #"finds the icon in a packaged app", #"the main window gets the icon". A real `vite build` into a temporary folder held an identical `icon.png` | PASS |
| AC-7 | No name of another project | `noProjectSpecifics.test.ts`#"the logo files carry no project-specific names" and the existing scans of `src/` and `test/` | PASS |

## Goal Assessment

The goal asks for better looking pages with a logo and designs that do not depend on OMS. For this repository that is
met: the README has a new banner, the logo exists for light and dark backgrounds, and the app has an icon, which it lacked. Lettering, colour and
drawing are the project's own.

Not shown here: the installers were not built (they need Windows) and the window was not opened with the new icon; the tests check the files and the
wiring. The link preview is a repository setting and needs an upload by the maintainer, which the approved proposal leaves out. The knowledge-server
half of the goal is KS-0023.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view changes |
| P-03 | The renderer reaches the system only through preload IPC | N/A | No renderer code changes |
| P-04 | External commands run without a shell, with validated arguments | N/A | No command is run |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No handler changes |
| P-06 | Settings and contracts evolve compatibly | N/A | No setting or contract changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | |
| P-08 | Simplicity and dependencies | PASS | |
| P-09 | Documentation follows behaviour | PASS | |

## Reviews

| Review | Ran | Findings |
|---|---|---|
| code-review | yes | 0 |
| security-review | n/a: no security-relevant path is changed | 0 |
| acceptance-review | yes | 2 |

| Finding | Source | What | Resolution | Notes |
|---|---|---|---|---|
| F-1 | acceptance-review | The mark is small in the icon's tile and hard to read at 16 pixels | rejected | Real, but no criterion covers it and the drawing is the one the maintainer approved. A larger mark is their choice; see Follow-ups |
| F-2 | acceptance-review | `spec/README.md` called `link-preview.svg` GitHub's social preview, which it is not until it is uploaded | fixed | It now says "the source of GitHub's social preview image" |

## Automated Evidence

`evidence/last-run.json`, 2026-12-31T09:54:33Z: pass. Policy check without errors; `npm run typecheck` exit 0; `npm test` exit 0 (1191 passed and 4
skipped, all in `OkfCli.test.ts`, which this ticket does not touch; then the perf tests).

## Follow-ups

- Upload the link preview in the repository's settings (maintainer): `drafts/developer-cockpit-link-preview.png`.
- Decide whether the icon's mark should be larger in its tile, for small sizes.
- Look at the window and installer icon on Windows at the next release build.

## Verdict

Verdict: GOAL MET
