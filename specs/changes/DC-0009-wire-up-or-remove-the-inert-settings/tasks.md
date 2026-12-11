# Tasks — DC-0009: Wire up or remove the inert settings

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

- [x] **T-1** Write the font size tests: editorFontSize unit test, the FilePreview/DocumentEditor render tests, the live-update test and the source test over the six editors (AC-1, AC-2)
  - files: test/shared/editorFontSize.test.ts, test/renderer/editorFontSize.test.tsx
  - verify: `npx vitest run test/shared/editorFontSize.test.ts test/renderer/editorFontSize.test.tsx` fails because editorFontSize and useEditorFontSize do not exist and the editors pass 13 (red)
- [x] **T-2** Add editorFontSize, the useEditorFontSize hook, and use it in the six editors and the Settings fallback (AC-1, AC-2)
  - files: src/shared/types/config.ts, src/renderer/hooks/useEditorFontSize.ts, src/renderer/views/file-explorer/FilePreview.tsx, src/renderer/views/specs-editor/SpecEditor.tsx, src/renderer/views/spec-tickets/DocumentEditor.tsx, src/renderer/views/api-explorer/RequestPanel.tsx, src/renderer/views/storyboards/StepEditor.tsx, src/renderer/views/storyboards/StoryEditor.tsx, src/renderer/views/settings/SettingsView.tsx
  - verify: `npx vitest run test/shared/editorFontSize.test.ts test/renderer/editorFontSize.test.tsx` passes
- [x] **T-3** Write the removal tests: ConfigService migration and no-rewrite tests, and the Settings test for the removed controls (AC-3, AC-4, AC-5)
  - files: test/main/ConfigService.test.ts, test/renderer/SettingsView.test.tsx
  - verify: `npx vitest run test/main/ConfigService.test.ts test/renderer/SettingsView.test.tsx -t DC-0009` fails on the kept keys and the shown controls (red)
- [x] **T-4** Remove the five settings from the config shape, the defaults and Settings, and drop them in ConfigService.load (AC-3, AC-4, AC-5)
  - files: src/shared/types/config.ts, src/main/services/ConfigService.ts, src/renderer/views/settings/SettingsView.tsx, test/main/ConfigService.test.ts
  - verify: `npm run typecheck` exits 0 and `npx vitest run test/main/ConfigService.test.ts test/renderer/SettingsView.test.tsx` passes
- [x] **T-5** Write the documentation test, then update spec/03-views.md and spec/04-data-model.md (AC-6)
  - files: test/docs/settingsDocs.test.ts, spec/03-views.md, spec/04-data-model.md
  - verify: `npx vitest run test/docs/settingsDocs.test.ts` fails before the edit and passes after, and `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-6** Run spec verify (AC-7)
  - files: specs/changes/DC-0009-wire-up-or-remove-the-inert-settings/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0009` exits 0

## Notes

- T-1, T-3 and T-5 are red until the following task.
- T-4 updates the existing `keeps custom contract paths` test, which writes `autoGenerate` (design, Risks).
- T-3: the AC-4 test (no rewrite) passed before the change by design: it guards against the new migration saving files that hold none of the removed keys. The AC-3 and AC-5 tests were red.
