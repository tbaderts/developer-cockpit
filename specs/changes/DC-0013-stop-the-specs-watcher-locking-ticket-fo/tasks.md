# Tasks — DC-0013: Stop the specs watcher locking ticket folders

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

- [x] **T-1** Write the ticket-folder watcher tests: rename and CLI archive while watched, no handle below the ticket folders, native event mapping, missing folders, stop and retarget (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6)
  - files: test/main/WatcherService.tickets.test.ts
  - verify: `npx vitest run test/main/WatcherService.tickets.test.ts` fails on the handle, mapping and missing-specs tests (red; the rename itself only fails on Windows)
- [x] **T-2** Add TicketFoldersWatcher and use it in WatcherService, whose own chokidar ignores the ticket folders (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6)
  - files: src/main/services/TicketFoldersWatcher.ts, src/main/services/WatcherService.ts
  - verify: `npx vitest run test/main/WatcherService.tickets.test.ts` passes
- [x] **T-3** Confirm that the other watched paths behave as before (AC-4, AC-7)
  - files: test/main/WatcherService.test.ts
  - verify: `npx vitest run test/main/WatcherService.test.ts test/main/StoryboardService.watch.test.ts` passes without changes to these files
- [x] **T-4** Update the documentation of the watcher (AC-3)
  - files: spec/02-architecture.md, spec/03-views.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-5** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7)
  - verify: `node specs/tools/spec.mjs verify DC-0013` exits 0

## Notes

- AC-1 can only fail on Windows. Until the Windows CI job has run, this machine proves AC-3, the cause.
