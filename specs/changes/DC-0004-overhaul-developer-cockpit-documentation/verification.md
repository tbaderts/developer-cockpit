# Verification — DC-0004: Overhaul developer-cockpit documentation

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests below are in `test/docs/docsCheck.test.ts`. The file ran in the latest `spec verify`
with 14/14 passing (`evidence/developer-cockpit-2.log`, line 443: `✓ test/docs/docsCheck.test.ts (14 tests)`).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | README has the 7 sections and at least 3 local SVGs; the check exits 0 | `#the repository passes docs-check` (asserts the seven sections and `minSvg >= 3` in the config, and no errors on the repository); `#SECTIONS and SVG-COUNT flag a README without them`. `node scripts/docs-check/docs-check.mjs` → `docs-check: 0 error(s)`, exit 0. The README embeds banner, architecture, view-dashboard and view-spec-tickets (4). | PASS |
| AC-2 | Embedded SVGs are well-formed, have a viewBox, are script/handler/external-free and theme-legible | `#svgProblems accepts the house style and rejects unsafe SVGs` (the five repository SVGs pass; script, foreignObject, image, onload, external href, no viewBox, malformed XML and a transparent background each fail); `#SVG-RULES reports an embedded SVG with a script, by file`. Each SVG was also rendered to PNG in Chrome and checked by eye. | PASS |
| AC-3 | Relative links resolve in README, `spec/**`, `specs/project.md`, the policies | `#LINKS reports a broken relative link` and `#LINKS checks reference-style links and the exact case of the target` (fixtures; the second added after review); the repository run of AC-1 reports no LINKS finding. | PASS |
| AC-4 | No retired terms in live docs; `spec/disclaim.txt` absent | `#RETIRED and ABSENT report retired terms and forbidden files` (fixture); repository run has no RETIRED or ABSENT finding; `spec/disclaim.txt` is deleted (`git status`: `D spec/disclaim.txt`). | PASS |
| AC-5 | Every sidebar view label in Features, every top-level `cockpit.yaml` key in Configuration | `#VIEWS and CONFIG-KEYS report undocumented views and keys`, `#VIEWS and CONFIG-KEYS read sources with Windows line endings`, `#the source parsers match the real NAV_ITEMS and schema` (the text parsers equal the imported `NAV_ITEMS` labels, which `Sidebar.tsx` renders, and `projectConfigSchema` keys); repository run has no VIEWS or CONFIG-KEYS finding. | PASS |
| AC-6 | `spec/README.md` links every `spec/*.md`; `knowledgeBase.root` names the docs folder | `#INDEX reports an unindexed document and a wrong knowledge-base root`; repository run has no INDEX finding (`spec/README.md` links 01–06; `cockpit.yaml` has `root: spec`). | PASS |
| AC-7 | Fixtures prove each failure mode; a clean fixture exits 0 | `#the valid fixture has no findings`; `#the CLI exits 1 with file and rule, 0 when clean, 2 on bad usage` plus the per-rule fixture tests above. | PASS |
| AC-8 | A CI job runs the check, and a finding fails the job | `#CI runs docs-check in its own job` (job `docs` on push to main and pull_request, step `run: node scripts/docs-check/docs-check.mjs`, no `continue-on-error`); failure on a finding follows from exit 1 (AC-7). | PASS |

## Goal Assessment

The ticket asked for four things.

- **A professional README with SVG graphics.** Done. It has a banner, an architecture diagram and
  two view wireframes, and covers purpose, architecture, core features, running and building, and
  `cockpit.yaml` configuration.
- **A `spec/` series brought up to date with the code.** Done. Eleven numbered files plus
  `disclaim.txt` became six documents, each checked claim by claim against `src/`. Several claims
  were corrected along the way, for example the events that are declared but never sent, and the
  unified diff view.
- **OMS leftovers removed.** Done. The storyboard examples now use a neutral online-shop journey,
  and the retired terms are enforced by the check.
- **A CI structure check like OMS docs-check.** Done.

The ACs check the documents' structure, not whether each sentence is accurate. Accuracy rests on
the claim-by-claim review during implementation and on the independent reviewer's spot checks
(below). Left out on purpose, as the proposal scoped:

- `src` comments;
- the `electron-builder.yml` appId;
- test fixtures with sample data from the OMS;
- raster screenshots.

## Policy Review

The diff touches no file under `src/`: `git status` shows only docs, `scripts/docs-check/`,
`test/docs/`, the test fixtures, `ci.yml` and `specs/`.

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | No `src/` change; `noProjectSpecifics.test.ts` passed in this run (log line 742). Live docs no longer name OMS components, which the RETIRED rule enforces. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view code changed. |
| P-03 | The renderer reaches the system only through preload IPC | N/A | No renderer code changed. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No `src/` code runs commands. The test spawns `node` with `execFileSync` and an argument list. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | N/A | No settings, schema or IPC type change. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Every AC maps to a passing test (table above). T-1 and T-4 were written red before the checker and the documents. |
| P-08 | Simplicity and dependencies | PASS | No new dependency: the checker uses Node built-ins only, and the CI test uses `yaml`, which was already a dependency. One small CI job was added. |
| P-09 | Documentation follows behaviour | PASS | This ticket is the documentation. VIEWS and CONFIG-KEYS now fail CI when a view or a `cockpit.yaml` key goes undocumented, and `specs/project.md` tells agents so. |

## Independent Review

The spec-reviewer agent marked all eight ACs as proven and every policy as PASS or N/A. It said the
goal was met, with no blocking findings, and listed nine findings:

| # | Finding | Resolution |
|---|---|---|
| 1 | major: the README said `COCKPIT_WORKSPACE_ROOT` disables the selector; switching is actually refused with an error | Fixed: the env table now says switching is refused while it is set. |
| 2 | major: "opens the Git repository it is started from" is wrong. The order is: env var, then the saved path, then the repository the app's own code sits in (`detectWorkspaceRoot(__dirname)`). | Fixed in README.md (Getting started), `spec/03-views.md` (Workspace selector) and `spec/04-data-model.md`. Confirmed in `ConfigService.ts:97-101, 164`. |
| 3 | minor: the IPC table had a `window.cockpit.aiKeys` area, which does not exist, and missed the `k8s:*` exception | Fixed: the row is now `ai` (with `ai.keys`), and the rule names the `k8s:*` and `ai:keys:*` channels. |
| 4 | minor: `general.fontSize`, `scm.autoFetch`/`fetchIntervalSeconds`, `knowledgeBase.fileExtensions`/`excludePatterns` and `specs.autoGenerate` are read by no code | Confirmed by grep (editors hard-code 13 px). Marked "saved, no effect yet" in `spec/03-views.md` and `spec/04-data-model.md`; follow-up below. |
| 5 | minor: the `cockpit.yaml` comment still said "original design documents" | Fixed: now "design and reference documents (spec/README.md)". |
| 6 | minor: on Windows, link targets were checked without regard to case, so `Images/Banner.svg` would pass CI and break on GitHub | Fixed, test first: inside the walked tree, `exists()` now uses exact-case file and folder sets. The new test `#LINKS checks reference-style links and the exact case of the target` was red, then green. |
| 7 | minor: reference-style link definitions were not checked | Fixed in the same test and change: `[label]: path` definitions are checked; footnotes are excluded. |
| 8 | minor: `src/main/services/ci/CiProvider.ts` and the engine-installed `specs/README.md` still point at deleted `spec/` files | Out of scope (no `src/` changes; engine files come from oms). Follow-ups below. |
| 9 | note: the PNG render of `view-spec-tickets` was older than the SVG and showed an overlap | Re-rendered from the current SVG; no overlap. |

The reviewer also spot-checked about 35 other factual claims against `src/` (ports, defaults, file
names, limits, timeouts, tab names). All of them matched.

## Automated Evidence

`evidence/last-run.json`:

- Ran 2026-12-11T11:26:44Z, after the review fixes, for module `developer-cockpit`, with result `pass`.
- Policy check: PASS, no errors or warnings, covering changes since main (merge-base e6c2860a).
- `npm run typecheck`: exit 0 after 17 s (`evidence/developer-cockpit-1.log`).
- `npm test`: exit 0 after 125 s (`evidence/developer-cockpit-2.log`). 139 test files passed and 1 was skipped; 915 tests passed and 16 were skipped; the perf suite passed 1 of 1.

`node scripts/docs-check/docs-check.mjs` reported `docs-check: 0 error(s)` and exited 0.

## Follow-ups

- `electron-builder.yml` still has `appId: com.oms.developer-cockpit`. Renaming it changes the
  installed app's identity (where settings live, upgrades), so it needs its own ticket.
- A comment in `src/main/services/ci/CiProvider.ts` refers to `spec/08-extension-points.md §1.1`,
  which this ticket deleted. Point it at `spec/02-architecture.md` the next time that file is
  touched (`src/` was out of scope).
- `config:changed`, `kb:updated` and `git:changed` are declared event types that nothing sends.
  `spec/02-architecture.md` now says so. Either send them or remove them.
- Six personal settings are saved but have no effect: `general.fontSize`, `scm.autoFetch`,
  `scm.fetchIntervalSeconds`, `knowledgeBase.fileExtensions`, `knowledgeBase.excludePatterns` and
  `specs.autoGenerate`. Wire them up or remove them from Settings.
- `specs/README.md` (installed by the spec engine) refers to `spec/03-features.md §1`. Fix it in the
  engine's source in oms.
- Test fixtures and e2e seeds still use sample data from the OMS (out of scope here).

## Verdict

Verdict: GOAL MET
