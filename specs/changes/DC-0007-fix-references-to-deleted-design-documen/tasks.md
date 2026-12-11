# Tasks — DC-0007: Fix references to deleted design documents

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

- [x] **T-1** Write the reference test: scanner sample test, repository scan, and the per-file pointer test (AC-1, AC-2, AC-3, AC-4, AC-5)
  - files: test/docs/docReferences.test.ts
  - verify: `npx vitest run test/docs/docReferences.test.ts` passes the scanner sample test and fails the repository and pointer tests on CiProvider.ts and the source-spec comments (red)
- [x] **T-2** Point CiProvider.ts and the eleven storyboard comments at spec/02-architecture.md and spec/06-storyboards.md sections (AC-1, AC-2, AC-3, AC-5)
  - files: src/main/services/ci/CiProvider.ts, src/main/storyboards/assets.ts, src/main/storyboards/svgSafety.ts, src/main/storyboards/cli/checkStoryboards.ts, src/main/storyboards/EvidenceService.ts, src/main/storyboards/LinkIndexService.ts, src/main/storyboards/StoryboardAiService.ts, src/main/storyboards/StoryboardExportService.ts, src/shared/storyboards/ids.ts, src/shared/storyboards/labels.ts, src/shared/storyboards/mermaid.ts, src/shared/storyboards/validate.ts
  - verify: `npx vitest run test/docs/docReferences.test.ts -t "storyboard and CI comments"` passes
- [x] **T-3** Fix the test-helper comments and the specs/README.md pointer (AC-1, AC-3)
  - files: test/renderer/storyboard-fixtures.ts, test/fixtures/storyboards.ts, specs/README.md
  - verify: `npx vitest run test/docs/docReferences.test.ts` passes
- [x] **T-4** Run spec verify
  - files: specs/changes/DC-0007-fix-references-to-deleted-design-documen/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0007` exits 0

## Notes

- T-1 is deliberately red on the repository until T-2 and T-3 fix the pointers.
