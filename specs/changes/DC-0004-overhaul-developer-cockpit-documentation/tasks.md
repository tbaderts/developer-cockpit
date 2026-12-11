# Tasks — DC-0004: Overhaul developer-cockpit documentation

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes. Keep tasks small (one focused change, about one
> red→green cycle) and in dependency order:
>
> 1. Contracts (oms-contracts) and regeneration
> 2. Migration (new Liquibase changelog)
> 3. Behaviour, one task per AC or slice: write the failing test, implement, make it green
> 4. Wiring: API, messaging, configuration
> 5. Observability (logs, metrics)
> 6. Knowledge base and docs
> 7. Full verification (`spec verify`)
>
> Format, which the gate parses:
>
> ```
> - [ ] **T-1** Imperative summary (AC-1, AC-2)
>   - files: path/one.java, path/two.yaml
>   - verify: `./gradlew test --tests 'org.example.oms…SomeTest'` passes
> ```
>
> Every AC must be covered by at least one task, and every task needs a `verify:` line. Tasks may
> be added during implementation; record why under Notes.

## Tasks

- [x] **T-1** Write the failing fixture tests for the checker: a valid fixture tree and one broken case per rule (SECTIONS, SVG-COUNT, SVG-RULES, LINKS, RETIRED, ABSENT, VIEWS, CONFIG-KEYS, INDEX), the CLI exit codes, and a CRLF source fixture (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7)
  - files: test/docs/docsCheck.test.ts, test/fixtures/docs-check/**
  - verify: `npx vitest run test/docs/docsCheck.test.ts` fails because `scripts/docs-check/docs-check.mjs` does not exist yet (red)
- [x] **T-2** Implement `scripts/docs-check/docs-check.mjs` and `docs-check.config.json` (port of OMS docs-check, no dependencies, plus the VIEWS, CONFIG-KEYS, INDEX and ABSENT rules) until the fixture tests pass (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7)
  - files: scripts/docs-check/docs-check.mjs, scripts/docs-check/docs-check.config.json
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "SECTIONS|svgProblems|LINKS|RETIRED|VIEWS|INDEX|CLI"` passes
- [x] **T-3** Add the parser guard test (navLabels and schemaKeys against the imported NAV_ITEMS and projectConfigSchema) and make it pass (AC-5)
  - files: test/docs/docsCheck.test.ts, scripts/docs-check/docs-check.mjs
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "source parsers"` passes
- [x] **T-4** Add the repository test (`the repository passes docs-check`) and the CI test (`CI runs docs-check in its own job`); both fail on the current repository (AC-1, AC-8)
  - files: test/docs/docsCheck.test.ts
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "repository passes|CI runs"` fails, listing the current README and spec/ findings (red)
- [x] **T-5** Add the `docs` job to the CI workflow (AC-8)
  - files: .github/workflows/ci.yml
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "CI runs"` passes
- [x] **T-6** Draw the SVGs in the house style: banner, architecture, view-dashboard, view-spec-tickets, view-knowledge-base (AC-1, AC-2)
  - files: spec/images/banner.svg, spec/images/architecture.svg, spec/images/view-dashboard.svg, spec/images/view-spec-tickets.svg, spec/images/view-knowledge-base.svg
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "svgProblems"` passes with the repository SVGs included, and each renders to PNG in a scratch Chromium/Electron script without errors
- [x] **T-7** Write spec/01-overview.md and spec/02-architecture.md from the old 01, 02, 04, 06 and 09, every claim checked against src/ (AC-3, AC-4)
  - files: spec/01-overview.md, spec/02-architecture.md
  - verify: `node scripts/docs-check/docs-check.mjs` reports no LINKS or RETIRED finding for these two files
- [x] **T-8** Write spec/03-views.md (one section per NAV_ITEMS view, from old 03 and the README's per-view sections; Contracts, API Explorer and Settings described as the code is) (AC-3, AC-4)
  - files: spec/03-views.md
  - verify: `node scripts/docs-check/docs-check.mjs` reports no LINKS or RETIRED finding for spec/03-views.md, and every NAV_ITEMS label is a `##` heading in it
- [x] **T-9** Write spec/04-data-model.md, spec/05-ai.md and spec/06-storyboards.md from old 05, 07 and 11 (AC-3, AC-4)
  - files: spec/04-data-model.md, spec/05-ai.md, spec/06-storyboards.md
  - verify: `node scripts/docs-check/docs-check.mjs` reports no LINKS or RETIRED finding for these three files
- [x] **T-10** Delete the superseded spec/ files and disclaim.txt, and rewrite spec/README.md as the index (AC-4, AC-6)
  - files: spec/README.md, spec/01-vision.md, spec/02-information-architecture.md, spec/03-features.md, spec/04-backend-services.md, spec/05-data-model.md, spec/06-realtime.md, spec/07-ai-integration.md, spec/08-extension-points.md, spec/09-tech-stack-options.md, spec/10-implementation-guide.md, spec/11-storyboards.md, spec/disclaim.txt
  - verify: `node scripts/docs-check/docs-check.mjs` reports no INDEX, ABSENT or spec/ RETIRED findings
- [x] **T-11** Rewrite README.md (Overview, Architecture, Features, Getting started, Configuration, Documentation, Development workflow; at least 3 SVGs) (AC-1, AC-5)
  - files: README.md
  - verify: `node scripts/docs-check/docs-check.mjs` reports no SECTIONS, SVG-COUNT, VIEWS or CONFIG-KEYS finding
- [x] **T-12** Update specs/project.md (Where to read first, Tests) and write scripts/docs-check/README.md (AC-3)
  - files: specs/project.md, scripts/docs-check/README.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0 and `npx vitest run test/docs/docsCheck.test.ts` passes
- [x] **T-13** Run spec verify
  - files: specs/changes/DC-0004-overhaul-developer-cockpit-documentation/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0004` exits 0

## Notes

- T-1 and T-4 are deliberately red. T-4 stays red until T-12, because the repository test turns
  green only once all documents are fixed.
