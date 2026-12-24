# Tasks — DC-0011: Offer request changes next to Approve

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

- [x] **T-1** Refresh the test copy of the spec engine and regenerate its CLI snapshots (AC-3)
  - files: test/fixtures/spec-toolkit/tools/spec.mjs, test/fixtures/spec-toolkit/tools/settings-hooks.json, test/main/__snapshots__/spec-cli/*
  - verify: `npx vitest run test/main/spec-cli-draft.test.ts test/main/SpecTicketsService.test.ts test/main/SpecTicketsService.actions.test.ts test/main/noProjectSpecifics.test.ts` passes and the snapshot diff contains only engine additions
- [x] **T-2** Write the main-process tests, then map changesRequested and add the request-changes action (AC-3, AC-4, AC-6)
  - files: src/shared/types/specTickets.ts, src/main/services/SpecTicketsService.ts, test/main/SpecTicketsService.actions.test.ts, test/main/SpecTicketsService.test.ts
  - verify: `npx vitest run test/main/SpecTicketsService.actions.test.ts test/main/SpecTicketsService.test.ts` passes
- [x] **T-3** Write the badge tests, then show the awaiting and changes-requested states in StageBadge and the feedback in the ticket header (AC-5, AC-6)
  - files: src/renderer/views/spec-tickets/StageProgress.tsx, src/renderer/views/spec-tickets/TicketDetail.tsx, test/renderer/StageBadge.test.tsx, test/renderer/TicketTable.test.tsx, test/renderer/TicketSwitcher.test.tsx, test/renderer/TicketDetail.test.tsx
  - verify: `npx vitest run test/renderer/StageBadge.test.tsx test/renderer/TicketTable.test.tsx test/renderer/TicketSwitcher.test.tsx test/renderer/TicketDetail.test.tsx` passes
- [x] **T-4** Write the action tests, then add the Request changes button and dialog (AC-1, AC-2, AC-7)
  - files: src/renderer/views/spec-tickets/TicketActions.tsx, src/renderer/views/spec-tickets/RequestChangesDialog.tsx, test/renderer/TicketActions.test.tsx, test/renderer/DocumentEditor.guards.test.tsx
  - verify: `npx vitest run test/renderer/TicketActions.test.tsx test/renderer/DocumentEditor.guards.test.tsx` passes
- [x] **T-5** Write the signal test, then classify a changes-requested entry as attention (AC-8)
  - files: src/renderer/lib/signals.ts, test/renderer/signals.test.ts
  - verify: `npx vitest run test/renderer/signals.test.ts` passes
- [x] **T-6** Update the documentation of the badge, the action, the signal level and the front matter
  - files: spec/03-views.md, spec/04-data-model.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-7** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8)
  - verify: `node specs/tools/spec.mjs verify DC-0011` exits 0

## Notes

- T-1 is shared groundwork: DC-0012 needs the refreshed engine copy as well.
