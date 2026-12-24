# Tasks — DC-0008: Send or remove the unused event types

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

- [x] **T-1** Write the event contract test: checker sample test, repository contract, and the architecture document test (AC-1, AC-2, AC-3, AC-4)
  - files: test/main/eventContract.test.ts
  - verify: `npx vitest run test/main/eventContract.test.ts` passes the checker sample test and fails the repository tests on config:changed, kb:updated and git:changed (red)
- [x] **T-2** Remove the three unused members from EventType (AC-1, AC-2, AC-5)
  - files: src/shared/types/events.ts
  - verify: `npm run typecheck` exits 0 and `npx vitest run test/main/eventContract.test.ts -t "unused types"` passes
- [x] **T-3** Update the Events section of spec/02-architecture.md (AC-3)
  - files: spec/02-architecture.md
  - verify: `npx vitest run test/main/eventContract.test.ts` passes and `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-4** Run spec verify (AC-5)
  - files: specs/changes/DC-0008-send-or-remove-the-unused-event-types/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0008` exits 0

## Notes

- T-1 is deliberately red on the repository until T-2 and T-3 remove the types and the sentence.
- T-3: the plan first named `npm run docs:check`, which does not exist; the docs check runs as `node scripts/docs-check/docs-check.mjs` (as in CI). Corrected before implementing.
