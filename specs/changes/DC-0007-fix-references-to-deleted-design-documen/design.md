# Design — DC-0007: Fix references to deleted design documents

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

The stale references, by file:

| File:line | Today | Target |
|---|---|---|
| `src/main/services/ci/CiProvider.ts:5` | `(spec/08-extension-points.md §1.1)` | `(spec/02-architecture.md, services table)`. The table row for `services/ci/` says "`CiProvider` is the seam for other providers". |
| `src/main/storyboards/assets.ts:44` | source-spec §7.5 | `spec/06-storyboards.md §7.5` (Assets and SVG safety) |
| `src/main/storyboards/svgSafety.ts:16` | source-spec §7.5 | `spec/06-storyboards.md §7.5` |
| `src/main/storyboards/cli/checkStoryboards.ts:1` | source-spec §13 | `spec/06-storyboards.md §10` (Configuration and CI) |
| `src/main/storyboards/EvidenceService.ts:32` | source-spec §6 | `spec/06-storyboards.md §6` (Evidence and provenance) |
| `src/main/storyboards/LinkIndexService.ts:27` | source-spec §5.6 | `spec/06-storyboards.md §7.1` (the services table describes `LinkIndexService`'s sources and caching) |
| `src/main/storyboards/StoryboardAiService.ts:40` | source-spec §10 | `spec/06-storyboards.md §9` (AI assists) |
| `src/main/storyboards/StoryboardExportService.ts:53` | source-spec §9 | `spec/06-storyboards.md §8` (Generated outputs) |
| `src/shared/storyboards/ids.ts:1` | source-spec §5.2 | `spec/06-storyboards.md §5.1` (Layout: the slug rule) |
| `src/shared/storyboards/labels.ts:2` | source-spec §5.8 | `spec/06-storyboards.md §5.1` (labels such as `3a` are derived from the order) |
| `src/shared/storyboards/mermaid.ts:1` | source-spec §9.1 | `spec/06-storyboards.md §8` |
| `src/shared/storyboards/validate.ts:1` | source-spec §7.3 | `spec/06-storyboards.md §7.3` (Validation) |
| `test/renderer/storyboard-fixtures.ts:11` | "The source-spec example" | "The SPEC-0014 example" |
| `test/fixtures/storyboards.ts:57` | "the source-spec example story" | "the SPEC-0014 example story". Fixtures are outside the scan, but the comment is fixed for consistency. |
| `specs/README.md:97` | `spec/03-features.md` §1 | `spec/03-views.md` (Spec Tickets) |

The headings of `spec/06-storyboards.md` are numbered `## 1.` … `## 13.` and `### 4.1` … `### 7.5`
(lines 18–481). Every target section above exists.

There is no existing reference check. The closest examples are:

- `test/main/noProjectSpecifics.test.ts`: a line scan with a reported `file:line: text` (and the
  `hitsIn` helper from DC-0006);
- `scripts/docs-check` `LINKS`: Markdown links only, `spec/` and README.

## Approach

1. **Fix the comments and the README line** as in the table. The wording around each reference
   stays the same; only the pointer changes.
2. **New test, `test/docs/docReferences.test.ts`:**
   - `const REF = /\bspec\/([\w.-]+\.md)(?:\s*§\s*(\d+(?:\.\d+)*))?/g` and `/source-spec/i`.
   - `scanText(label, text, isCode)` returns findings `"<label>:<line>: <message>"`. For code files
     (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`), only the comment part of each line is read:
     - lines whose trimmed text starts with `//`, `/*` or `*`;
     - the text after a ` //` on a code line.

     Markdown and JSON files are read whole.
   - Each reference must name an existing file `spec/<name>`. When `§N` is given, that file must
     have a heading `^#{1,6} N[. ]`. The scanner caches the headings per file.
   - The test scans:
     - `src/`, except `src/renderer/public/` (vendored assets);
     - `e2e/`;
     - `scripts/`;
     - `test/`, except `test/fixtures/`;
     - `specs/README.md` and `specs/project.md`.
   - Test cases:
     - `the repository's references to spec/ documents resolve` covers AC-1, AC-2, AC-3 and AC-5;
     - `the scanner reports a missing file, a missing section and source-spec, with file and line`
       covers AC-4 and runs on sample strings;
     - `the storyboard and CI comments point at the current documents` covers AC-5: each of the
       twelve `src` files mentions `spec/06-storyboards.md §` or `spec/02-architecture.md`.

| What Changes (proposal) | Where |
|---|---|
| `CiProvider.ts` pointer | `src/main/services/ci/CiProvider.ts` |
| Eleven storyboard pointers | the eleven files above |
| `specs/README.md` pointer | `specs/README.md` |
| Reference test | `test/docs/docReferences.test.ts` |

## Contract Changes

None. Only comments change.

## Data & Persistence

None.

## Events & Messaging

None.

## Domain, State & Orchestration

None.

## Alternatives & Decisions

- **Decision: in code files, the scan reads comments only; string literals are data.**
  `test/docs/docsCheck.test.ts` writes fixture files named `spec/01-intro.md` and
  `spec/07-extra.md` into temporary folders. Those are paths, not references to this repository's
  documents. Reading whole files would force an ad-hoc exclusion list. No file under `src/` names a
  `spec/` document outside a comment. The alternative was to exclude `test/docs/`, which was
  rejected because it would hide real comment references there too.
- **Decision: comments name the target as `spec/06-storyboards.md §N`, not "source-spec".** The
  build doc is in this repository and its numbers are checked. The original requirements stay
  reachable through SPEC-0014 in the oms archive, which the doc's intro no longer names. That's
  fine, because the doc describes what is built.
- **Decision: a vitest test, not a docs-check rule.** This is the proposal's assumption: the check
  reads source code, which docs-check does not, and `npm test` already runs in `spec verify` and CI.
- **No new dependency** (P-08).

## Risks & Mitigations

- **A heading is renumbered later and a comment's `§N` goes stale.** The test fails and names the
  file and line, which is the point.
- **The comment heuristic misses a reference after code on the same line without ` //`, or inside a
  JSDoc block opened mid-line.** Such references are rare. The heuristic accepts both line and
  block comment styles used in this codebase, and the sample test pins the forms it reads.
- **A comment contains a URL with `//`.** A URL is not a `spec/<name>.md` reference unless it
  contains one, in which case checking it is right anyway.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (repo) | `test/docs/docReferences.test.ts#the repository's references to spec/ documents resolve` | Scanning the listed folders and files yields no "missing file" finding; at least the 13 known references are seen. |
| AC-2 | unit (repo) | same test | No "missing section" finding: every `§N` is a numbered heading of its file. |
| AC-3 | unit (repo) | same test | No "source-spec" finding. |
| AC-4 | unit | `test/docs/docReferences.test.ts#the scanner reports a missing file, a missing section and source-spec, with file and line` | `scanText('x.ts', '// see spec/99-gone.md\nconst a = 1; // spec/06-storyboards.md §42\n/* source-spec §1 */\nwrite(\'spec/07-extra.md\')', true)` returns exactly three findings, on lines 1, 2 and 3, and none for the string literal on line 4. |
| AC-5 | unit (repo) | `test/docs/docReferences.test.ts#the storyboard and CI comments point at the current documents` | Each of the 12 `src` files listed in Context contains `spec/06-storyboards.md §` (11 files) or `spec/02-architecture.md` (`CiProvider.ts`). |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | Comments now point at this repository's documents instead of a file in the oms archive. `noProjectSpecifics.test.ts` keeps running. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No behaviour change. |
| P-03 | The renderer reaches the system only through preload IPC | n/a | No behaviour change. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command execution. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | n/a | No settings or contract change. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | The reference test is written first and is red on the current comments. |
| P-08 | Simplicity and dependencies | comply | One test file, no dependency. |
| P-09 | Documentation follows behaviour | comply | Pointers from code to docs now resolve, and the test keeps them resolving. |

## Knowledge Base Updates

- `specs/README.md`: the Spec Tickets pointer now names `spec/03-views.md`.
- No `spec/` document changes; the comments point at existing sections.
