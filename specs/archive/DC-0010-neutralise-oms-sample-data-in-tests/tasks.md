# Tasks — DC-0010: Neutralise OMS sample data in tests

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

- [x] **T-1** Write the guard: DOMAIN_TERM, ALLOWED, sampleDataHits, the sample, stale and repository tests, and the no-host-tests test (AC-1, AC-2, AC-3, AC-4)
  - files: test/main/noProjectSpecifics.test.ts
  - verify: `npx vitest run test/main/noProjectSpecifics.test.ts` passes the sample and stale tests and fails the repository and host-test checks with the OMS hits (red)
- [x] **T-2** Remove the host-repository tests; move the svg fixture assertion; add the parseEntities fixture test (AC-4)
  - files: test/main/omsSampleConfig.test.ts, test/main/checkStoryboards.test.ts, test/main/KbService.test.ts, test/main/LinkIndexService.test.ts, test/main/RequirementsService.test.ts, test/main/SpecsService.contracts.test.ts, test/main/svgSafety.test.ts
  - verify: `npx vitest run test/main/checkStoryboards.test.ts test/main/KbService.test.ts test/main/LinkIndexService.test.ts test/main/RequirementsService.test.ts test/main/SpecsService.contracts.test.ts test/main/svgSafety.test.ts` passes and `npx vitest run test/main/noProjectSpecifics.test.ts -t "host-repository"` passes
- [x] **T-3** Neutralise the spec-toolkit fixture and the workspace fixture, and regenerate the spec CLI snapshots (AC-1, AC-5)
  - files: test/fixtures/spec-toolkit/config.json, test/fixtures/spec-toolkit/policies/architecture-policies.md, test/fixtures/spec-toolkit/policies/rules.json, test/fixtures/spec-toolkit/templates/proposal.md, test/fixtures/spec-toolkit/templates/design.md, test/fixtures/spec-toolkit/templates/tasks.md, test/fixtures/spec-toolkit/templates/verification.md, test/fixtures/workspace.ts, test/main/__snapshots__/spec-cli/
  - verify: `npx vitest run test/main/SpecTicketsService` and the spec CLI snapshot test pass, and `git diff test/main/__snapshots__` shows only module renames
- [x] **T-4** Apply the Acme Shop mapping to the unit tests, fixtures and the two src comments (AC-1, AC-6)
  - files: test/main/*.test.ts, test/renderer/*.test.ts(x), test/renderer/storyboard-fixtures.ts, test/renderer/ticket-fixtures.ts, test/fixtures/storyboards.ts, test/shared/*.ts, test/main/stubMcpServer.ts, src/renderer/views/knowledge-base/KbChatDetails.tsx, src/shared/types/requirements.ts
  - verify: `npm run typecheck` exits 0, `npm test` passes, and `npx vitest run test/main/noProjectSpecifics.test.ts` reports hits only in e2e/
- [x] **T-5** Apply the mapping to the e2e seeds and run the e2e suite (AC-1, AC-7)
  - files: e2e/storyboard-seed.ts, e2e/storyboards.authoring.spec.ts
  - verify: `npx vitest run test/main/noProjectSpecifics.test.ts` passes and `npm run test:e2e` exits 0
- [x] **T-6** Run spec verify (AC-6)
  - files: specs/changes/DC-0010-neutralise-oms-sample-data-in-tests/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0010` exits 0

- [x] **T-7** Widen DOMAIN_TERM with the trading samples and record the three guard allowances in the design (AC-1, AC-3)
  - files: test/main/noProjectSpecifics.test.ts
  - verify: `npx vitest run test/main/noProjectSpecifics.test.ts` passes the sample test with the new terms and fails the repository test on the buy-gold story, the order states, exchange, Blotter, spot trade and FIX gateways (red)
- [x] **T-8** Apply the second-pass mapping (storyboard story, states, actors, containers, Side enum) to the tests, fixtures and e2e seeds (AC-1, AC-6)
  - files: test/fixtures/storyboards.ts, test/renderer/storyboard-fixtures.ts, test/shared/storyboardFactories.ts, test/main/*.test.ts, test/renderer/*.test.ts(x), test/shared/*.test.ts, e2e/storyboard-seed.ts, e2e/storyboards.export.spec.ts, e2e/storyboards.lazy.spec.ts
  - verify: `npm run typecheck` exits 0, `npm test` passes, including `test/main/noProjectSpecifics.test.ts`
- [x] **T-9** Rename the spec-toolkit simulator and explorer modules so the fixture rule glob covers them, and fix the SpecsService decoy comment (AC-5)
  - files: test/fixtures/spec-toolkit/config.json, test/fixtures/spec-toolkit/policies/rules.json, test/main/SpecsService.contracts.test.ts
  - verify: `npx vitest run test/main/spec-cli-draft.test.ts test/main/SpecTicketsService test/main/SpecsService.contracts.test.ts` passes
- [x] **T-10** Run the e2e suite again (AC-7)
  - files: e2e/
  - verify: `npm run test:e2e` exits 0
- [x] **T-11** Run spec verify (AC-6)
  - files: specs/changes/DC-0010-neutralise-oms-sample-data-in-tests/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0010` exits 0

## Notes

- T-1 is red until T-4 and T-5 finish the renames; its host-test check turns green in T-2.
- The replacement script lives in the session scratchpad and is not committed (design, Decisions).
- T-7 to T-11 were added after the verify review: the first pass left trading sample data without "oms" in it (design, Approach 2, second pass).
