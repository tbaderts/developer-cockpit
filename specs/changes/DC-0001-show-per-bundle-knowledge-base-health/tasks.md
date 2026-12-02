# Tasks — DC-0001: Show per-bundle knowledge base health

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

- [x] **T-1** Add the IPC types `KbScope`, `KbScopeStats`, `KbScopeStatsResult`, `KbRuleHelp`, optional `KbHealthReport.rules` and `kb.getScopeStats` in the cockpit API (AC-2, AC-6)
  - files: src/shared/types/kb.ts, src/shared/types/ipc.ts
  - verify: `npm run typecheck` passes
- [x] **T-2** Write the failing `getScopeStats` tests for an additional root and for folder scopes, then implement `KbService.getScopeStats` (AC-2, AC-3)
  - files: test/main/KbService.test.ts, src/main/services/KbService.ts
  - verify: `npx vitest run test/main/KbService.test.ts` passes, including "getScopeStats counts the documents of an additional root" and "getScopeStats of a folder includes its subfolders and not a same-prefix sibling"
- [x] **T-3** Write the failing `kb:getScopeStats` handler test, then add the validated, never-throwing handler and the preload binding (AC-2)
  - files: test/main/kb.ipc.test.ts, src/main/ipc/kb.ipc.ts, src/main/preload.ts
  - verify: `npx vitest run test/main/kb.ipc.test.ts` passes, including "kb:getScopeStats returns the counts, and ok false for an unknown or invalid scope"
- [x] **T-4** Write the failing panel tests for the scope selector, per-scope stats and the checker-error case; update the existing panel tests' mocks; implement bases loading, the selector and scope stats in the panel (AC-1, AC-4, AC-9)
  - files: test/renderer/KbHealthPanel.test.tsx, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx` passes, including "lists each knowledge base and its nested folders in the scope selector", "requirement and review-age stats show only for the whole main base" and "shows the checker error and still the scope stats"
- [x] **T-5** Write the failing tests for scoped findings and the additional-base note, then filter findings and summary counts by scope (AC-3, AC-5)
  - files: test/renderer/KbHealthPanel.test.tsx, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx` passes, including "a folder scope lists only its findings and counts" and "an additional base shows its stats and says it is not checked"
- [x] **T-6** Write the failing scope-fallback test, then fall back to the base (or first base) after a re-check when the selected folder is gone (AC-8)
  - files: test/renderer/KbHealthPanel.test.tsx, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx` passes, including "falls back to the whole base when the selected folder disappears"
- [x] **T-7** Write the failing rule-help test, then show the checker's `rules` description and fix under each group (AC-6)
  - files: test/renderer/KbHealthPanel.test.tsx, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx` passes, including "shows the checker's rule help, and nothing without it"
- [x] **T-8** Write the failing collapse test, then collapse rule groups with more than 10 findings behind an `aria-expanded` header button (AC-7)
  - files: test/renderer/KbHealthPanel.test.tsx, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx` passes, including "collapses a rule group with more than 10 findings"
- [x] **T-9** Document the Health panel's scope, per-scope statistics, collapsed groups and the checker's optional `rules` field in the README
  - files: README.md
  - verify: README's Knowledge Base section mentions the scope selector, that additional roots are not checked, and the `rules` report field with its shape
- [x] **T-10** Run spec verify (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9)
  - files: none
  - verify: `node specs/tools/spec.mjs verify DC-0001` exits 0

- [x] **T-11** Review fixes: write failing tests for a stale scope answer and for folder-scope findings in subfolders, at the root and in a same-prefix sibling, plus the handler's error path; then guard scope answers with a request counter and show stats only for the scope they were asked for (AC-3, AC-2)
  - files: test/renderer/KbHealthPanel.test.tsx, test/main/kb.ipc.test.ts, src/renderer/views/knowledge-base/KbHealthPanel.tsx
  - verify: `npx vitest run test/renderer/KbHealthPanel.test.tsx test/main/kb.ipc.test.ts` passes, including "a slow answer for an earlier scope does not replace the current scope's stats", "a folder scope lists only its findings and counts" and "kb:getScopeStats logs and returns ok false when scanning fails"
- [x] **T-12** Run spec verify again after the review fixes (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9)
  - files: none
  - verify: `node specs/tools/spec.mjs verify DC-0001` exits 0

## Notes

- T-4 to T-8 all touch `KbHealthPanel.tsx`; they are ordered so each adds one behaviour on top of the
  scope state introduced in T-4.
- T-4 to T-8: their tests were written together and seen failing (8 failures) before the panel was
  changed in one pass; each task's named test passes. The existing "shows stats and findings grouped
  by rule" test now waits for the Documents count, which comes from the scope statistics (loaded
  after the report) instead of the checker's report.
- T-11 and T-12 were added after the independent review (verify stage) found the stale-response
  guard untested and keyed only by scope, old-scope stats briefly shown after a scope change, and
  the findings filter's subfolder/root/sibling branches and the handler's error path untested.
