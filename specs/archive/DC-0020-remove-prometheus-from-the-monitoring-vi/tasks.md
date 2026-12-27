# Tasks — DC-0020: Remove Prometheus from the Monitoring view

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

- [x] **T-1** Rename the query API key and reject the removed settings in the schema (AC-2, AC-3)
  - files: src/shared/projectConfig.ts, test/shared/projectConfig.test.ts
  - verify: `npx vitest run test/shared/projectConfig.test.ts` passes
- [x] **T-2** Query panels only through `monitoring.metricsUrl` and delete the text parser (AC-1, AC-4)
  - files: src/main/services/MonitorService.ts, src/shared/prometheusParser.ts, src/shared/types/monitor.ts, test/main/MonitorService.test.ts, test/shared/prometheusParser.test.ts
  - verify: `npx vitest run test/main/MonitorService.test.ts` passes
- [x] **T-3** Pass panel results through the monitor store unchanged (AC-1)
  - files: src/renderer/stores/monitor.ts, test/renderer/monitor-store.test.ts
  - verify: `npx vitest run test/renderer/monitor-store.test.ts test/renderer/MonitorView.test.tsx test/renderer/MonitorTiles.test.tsx` and `npm run typecheck` pass
- [x] **T-4** Remove the remaining mentions from the Settings view, README, spec pages, diagram and example, and add the leftover check (AC-5)
  - files: src/renderer/views/settings/SettingsView.tsx, README.md, spec/, examples/cockpit.yaml, test/main/noRemovedMetricsSource.test.ts
  - verify: `npx vitest run test/main/noRemovedMetricsSource.test.ts test/docs` passes
- [x] **T-5** Rename the key in oms/cockpit.yaml and load that file with the new schema (AC-1)
  - files: ../oms/cockpit.yaml
  - verify: `parseProjectConfig` on the file reports no errors and 10 panels
- [x] **T-6** Run the policy check
  - verify: `node specs/tools/spec.mjs check` exits 0

## Notes

- T-5 edits the oms repository; that line is committed there with SPEC-0168.
