# Tasks — DC-0019: Add cockpit themes and improve the dark theme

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

- [x] **T-1** Add the theme list and `themeSetting`, and apply theme, base class and desktop changes in the config store (AC-1, AC-2, AC-6)
  - files: src/shared/types/config.ts, src/renderer/stores/config.ts, test/renderer/themeStore.test.ts
  - verify: `npx vitest run test/renderer/themeStore.test.ts` passes
- [x] **T-2** Write the six theme blocks, the new colours and `color-scheme` in the stylesheet (AC-3, AC-4, AC-5)
  - files: src/renderer/styles/globals.css, test/renderer/themeColors.test.ts, test/renderer/stageColors.test.ts
  - verify: `npx vitest run test/renderer/themeColors.test.ts test/renderer/stageColors.test.ts` passes
- [x] **T-3** Tie `dark:` styles to the cockpit's theme (AC-6)
  - files: src/renderer/styles/globals.css, test/renderer/darkVariant.test.ts
  - verify: `npx vitest run test/renderer/darkVariant.test.ts` passes
- [x] **T-4** Make all editors and Mermaid diagrams follow the theme (AC-6)
  - files: src/renderer/hooks/useEditorTheme.ts, src/renderer/components/MermaidDiagram.tsx, the six editor views, test/renderer/editorTheme.test.tsx, test/renderer/MermaidDiagram.test.tsx
  - verify: `npx vitest run test/renderer/editorTheme.test.tsx test/renderer/MermaidDiagram.test.tsx` passes
- [x] **T-5** Offer the themes with colour samples in Settings (AC-1)
  - files: src/renderer/views/settings/SettingsView.tsx, src/renderer/views/settings/ThemeSwatch.tsx, test/renderer/ThemeSettings.test.tsx
  - verify: `npx vitest run test/renderer/ThemeSettings.test.tsx test/renderer/SettingsView.test.tsx` passes
- [x] **T-6** Replace fixed palette colours in the views by theme colours (AC-7)
  - files: src/renderer/**/*.tsx, test/renderer/themeClasses.test.ts
  - verify: `npx vitest run test/renderer/themeClasses.test.ts` passes
- [x] **T-7** Mark the active sidebar entry (AC-8)
  - files: src/renderer/components/layout/Sidebar.tsx, test/renderer/Sidebar.test.tsx
  - verify: `npx vitest run test/renderer/Sidebar.test.tsx` passes
- [x] **T-8** Share one focus ring and a visible row hover in the shared components (AC-3, AC-4)
  - files: src/renderer/components/ui/*.tsx, views with `hover:bg-muted`, test/renderer/themeClasses.test.ts
  - verify: `npx vitest run test/renderer/themeClasses.test.ts` passes, with its check for `hover:bg-muted` and focus rings
- [x] **T-9** Look at the running app in every theme and correct what is unreadable (AC-3, AC-4, AC-6)
  - files: src/renderer/**
  - verify: screenshots of the Dashboard and Settings in all six themes, taken from the running app, show readable text and distinct surfaces
- [x] **T-10** Update the documentation (AC-1, AC-2)
  - files: README.md, spec/02-architecture.md, spec/03-views.md, spec/04-data-model.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-12** Fix the review's findings on contrast, hover and selection (AC-2, AC-3, AC-4)
  - files: test/renderer/themeColors.test.ts, test/renderer/themeClasses.test.ts, the views named in design D10
  - verify: `npx vitest run test/renderer/themeColors.test.ts test/renderer/themeClasses.test.ts test/renderer/ThemeSettings.test.tsx test/renderer/TicketSwitcher.test.tsx` passes
- [x] **T-11** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8)
  - verify: `node specs/tools/spec.mjs verify DC-0019` exits 0

## Notes

- T-12 was added after the independent review.
- T-9: the screenshots come from a second Electron instance against the requester's running dev server, with its own
  settings folder. Building would have replaced `dist/` under the running cockpit. The look led to D8 and D9.

<!-- Optional: sequencing constraints, tasks added during implementation and why. -->
