# Tasks — DC-0018: Archive done tickets from the cockpit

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
> - [x] **T-1** Imperative summary (AC-1, AC-2)
>   - files: path/one.java, path/two.yaml
>   - verify: `./gradlew test --tests 'org.example.oms…SomeTest'` passes
> ```
>
> Every AC must be covered by at least one task, and every task needs a `verify:` line. Tasks may
> be added during implementation; record why under Notes.

## Tasks

- [x] **T-1** Write the main-process tests, then add the archive action to the types and the service (AC-3, AC-4)
  - files: src/shared/types/specTickets.ts, src/main/services/SpecTicketsService.ts, test/main/SpecTicketsService.actions.test.ts
  - verify: `npx vitest run test/main/SpecTicketsService.actions.test.ts` passes
- [x] **T-2** Write the store tests, then keep an archived ticket open and leave a refused one as it was (AC-5, AC-6)
  - files: src/renderer/stores/specTickets.ts, test/renderer/specTickets-store.test.ts
  - verify: `npx vitest run test/renderer/specTickets-store.test.ts` passes
- [x] **T-3** Write the action tests, then add the Archive button and its confirmation (AC-1, AC-2, AC-5, AC-6)
  - files: src/renderer/views/spec-tickets/ArchiveDialog.tsx, src/renderer/views/spec-tickets/TicketActions.tsx, test/renderer/TicketActions.test.tsx
  - verify: `npx vitest run test/renderer/TicketActions.test.tsx` passes
- [x] **T-4** Document the archive action
  - files: spec/03-views.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-5** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6)
  - verify: `node specs/tools/spec.mjs verify DC-0018` exits 0

## Notes

<!-- Optional: sequencing constraints, tasks added during implementation and why. -->
