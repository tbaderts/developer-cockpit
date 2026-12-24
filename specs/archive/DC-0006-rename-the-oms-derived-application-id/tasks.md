# Tasks — DC-0006: Rename the OMS-derived application id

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

- [x] **T-1** Write the failing packaging tests: new app id, pinned installer GUID, settings locations independent of the id (AC-1, AC-2, AC-3)
  - files: test/main/packaging.test.ts
  - verify: `npx vitest run test/main/packaging.test.ts` fails on the app id and the GUID (red)
- [x] **T-2** Extend the neutrality guard to the packaging files with a hitsIn helper (AC-1, AC-4)
  - files: test/main/noProjectSpecifics.test.ts
  - verify: `npx vitest run test/main/noProjectSpecifics.test.ts` fails only on "packaging files" (electron-builder.yml:1 appId), with "hitsIn reports the file and line" passing
- [x] **T-3** Set the new app id and pin nsis.guid in electron-builder.yml (AC-1, AC-2)
  - files: electron-builder.yml
  - verify: `npx vitest run test/main/packaging.test.ts test/main/noProjectSpecifics.test.ts` passes
- [x] **T-4** Document the app id and the pinned GUID in spec/02-architecture.md (AC-2, AC-3)
  - files: spec/02-architecture.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-5** Run spec verify
  - files: specs/changes/DC-0006-rename-the-oms-derived-application-id/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0006` exits 0

## Notes

- T-1 and T-2 are deliberately red until T-3 changes electron-builder.yml.
