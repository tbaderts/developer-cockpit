# Tasks — DC-0012: Show live verify progress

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

- [x] **T-1** Write the main-process tests, then map verify and add logTail with its IPC channel (AC-5, AC-6, AC-7, AC-9)
  - files: src/shared/types/specTickets.ts, src/shared/types/ipc.ts, src/main/services/SpecTicketsService.ts, src/main/ipc/specTickets.ipc.ts, src/main/preload.ts, test/main/SpecTicketsService.verify.test.ts, test/main/SpecTicketsService.test.ts
  - verify: `npx vitest run test/main/SpecTicketsService.verify.test.ts test/main/SpecTicketsService.test.ts` passes
- [x] **T-2** Write the watcher test, then leave evidence logs out of specs:tickets-changed (AC-3, AC-6)
  - files: src/main/services/WatcherService.ts, test/main/WatcherService.test.ts
  - verify: `npx vitest run test/main/WatcherService.test.ts` passes
- [x] **T-3** Write the card tests, then add the progress helpers, the ticking clock and the Verify progress card (AC-1, AC-2, AC-3, AC-4, AC-5, AC-9)
  - files: src/renderer/lib/verify-progress.ts, src/renderer/hooks/useNow.ts, src/renderer/views/spec-tickets/VerifyProgress.tsx, src/renderer/views/spec-tickets/TicketDetail.tsx, test/renderer/VerifyProgress.test.tsx
  - verify: `npx vitest run test/renderer/VerifyProgress.test.tsx test/renderer/TicketDetail.test.tsx` passes
- [x] **T-4** Write the log tests, then follow the running command's log in the card (AC-6, AC-7, AC-10)
  - files: src/renderer/views/spec-tickets/VerifyProgress.tsx, test/renderer/VerifyProgress.test.tsx, test/renderer/ticket-fixtures.ts
  - verify: `npx vitest run test/renderer/VerifyProgress.test.tsx` passes
- [x] **T-5** Write the table tests, then add the verify line to the Dashboard table (AC-4, AC-5, AC-8)
  - files: src/renderer/views/dashboard/TicketTable.tsx, test/renderer/TicketTable.test.tsx
  - verify: `npx vitest run test/renderer/TicketTable.test.tsx` passes
- [x] **T-6** Write the test, then re-read the tickets every 30 s while a verification runs (AC-5)
  - files: src/renderer/components/SignalsWatcher.tsx, test/renderer/SignalsShell.test.tsx
  - verify: `npx vitest run test/renderer/SignalsShell.test.tsx` passes
- [x] **T-7** Update the documentation (AC-1, AC-8)
  - files: spec/02-architecture.md, spec/03-views.md, spec/04-data-model.md, README.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-8** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10)
  - verify: `node specs/tools/spec.mjs verify DC-0012` exits 0

## Notes

- Built after DC-0013, which changes the same watcher.
