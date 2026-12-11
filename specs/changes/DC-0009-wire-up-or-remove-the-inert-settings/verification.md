# Verification — DC-0009: Wire up or remove the inert settings

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests ran in the latest `spec verify` (`evidence/developer-cockpit-2.log`):

| Test file | Tests | Log line |
|---|---|---|
| `test/shared/editorFontSize.test.ts` | 1 | 2105 |
| `test/renderer/editorFontSize.test.tsx` | 3 | 1273 |
| `test/main/ConfigService.test.ts` | 21 | 1304 |
| `test/renderer/SettingsView.test.tsx` | 9 | 370 |
| `test/docs/settingsDocs.test.ts` | 1 | 2101 |

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | All six editors use the font size; bad values fall back to 14 | `editorFontSize.test.ts` › "accepts 10–24 and falls back to 14" covers 10, 18 and 24, and the fallback for 5, 9, 25, 30, 13.5, NaN, '18', undefined and null. `SettingsView.test.tsx` › "saves an out-of-range font size as the size the editors use (DC-0009)": typing 30 saves 14. `editorFontSize.test.tsx` › "FilePreview and DocumentEditor pass the configured font size": the mocked Monaco gets 18 for 18 and 14 for 30. "every Monaco editor takes its font size from the setting" finds exactly the six files: each calls `useEditorFontSize()` and passes `fontSize` in its `options`, and none still has a numeric `fontSize:` | PASS |
| AC-2 | A saved size reaches a mounted editor | `editorFontSize.test.tsx` › "a saved font size reaches a mounted editor": `FilePreview` mounts at 14, `saveConfig` saves 20, and the same mounted editor's next `options.fontSize` is 20 | PASS |
| AC-3 | Loading drops the five keys and keeps the rest | `ConfigService.test.ts` › "drops the removed settings and keeps the rest (DC-0009)". In memory and on disk, `scm`, `knowledgeBase` and `specs` equal the input minus the five keys. `defaultBranch: 'trunk'`, `rootPath: 'handbook'`, `additionalRoots`, the contract paths, `fontSize: 18` and `workspaces` survive. "a hand-edited non-object section does not discard the other settings (DC-0009)" passes too | PASS |
| AC-4 | A file without the keys is not rewritten | `ConfigService.test.ts` › "a file without removed settings is not rewritten (DC-0009)": bytes and mtime are unchanged after `load()` | PASS |
| AC-5 | The five controls are gone from Settings; Font Size remains | `SettingsView.test.tsx` › "offers no inert settings (DC-0009)": Font Size is present, and none of the five labels appears in the General, SCM, Knowledge Base or Specs tab | PASS |
| AC-6 | The docs no longer name the removed settings | `settingsDocs.test.ts` › "the settings documents match the config shape (DC-0009)": neither document contains the key names, the control names, "no effect yet" or "nothing reads them yet". `03-views.md` describes the "font size of the editors". `docs-check`: 0 errors | PASS |
| AC-7 | Typecheck and tests pass | `npm run typecheck` exit 0, `npm test` exit 0: 942 passed, 16 skipped (`evidence/last-run.json`; log lines 2117–2118) | PASS |

## Goal Assessment

The goal was to make each of the six settings do what Settings says, or remove it compatibly, and
to update `spec/03-views.md` and `spec/04-data-model.md`. Both outcomes are now in place:
- **Font size works.** All six Monaco editors follow General → Font Size and change live after a
  save. A hand-edited value outside 10–24 falls back to 14 instead of breaking the editors.
- **The other five are gone.** They are removed from Settings, the config shape and the defaults.
  An existing `config.json` loses exactly those keys on its next load, which saves the file once.
- **The documents match.** They describe only working settings and say how removed ones are
  handled.

The split (wire font size up, remove the other five) was the main decision, and it was approved in
the proposal.

Left out on purpose, as the proposal says:
- background `git fetch`;
- configurable knowledge-base file filters;
- generating code on save;
- scaling the rest of the UI with the font size.

One visible change follows from this: editors go from 13 px to 14 px, the value Settings always
showed.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | No project names or paths were added. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | PASS | No new actions. Auto fetch was removed instead of being added. |
| P-03 | The renderer reaches the system only through preload IPC | PASS | The font size comes from `useConfigStore`, which loads through `window.cockpit.config`. No new IPC channels. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No external commands were added. |
| P-05 | IPC handlers resolve to typed results and never throw | PASS | The migration runs inside `load()`'s existing `try/catch`. The `config` handlers are unchanged. |
| P-06 | Settings and contracts evolve compatibly | PASS | Old files keep loading. Removed keys are dropped from an explicit list (`REMOVED_KEYS`), not by an "unknown key" rule. The AC-3 test proves that optional keys without defaults (`workspaces`, `additionalRoots`) survive. No new required field. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | T-1, T-3 and T-5 ran red before their implementation: missing exports and literal 13; kept keys and visible controls; "auto fetch" still in the docs. AC-4's test passed before the change, because it guards against the migration rewriting files it should leave alone (tasks.md Notes). Every AC maps to a passing test. |
| P-08 | Simplicity and dependencies | PASS | One pure function, one hook, a removal list and a deletion. No dependencies; `package.json` is unchanged by this ticket. |
| P-09 | Documentation follows behaviour | PASS | `spec/03-views.md` and `spec/04-data-model.md` were updated in the same ticket and are guarded by the AC-6 test. |

## Independent Review

The spec-reviewer agent found the goal MET, with every AC proven and every policy PASS or N/A, and nothing blocking. It confirmed:
- **Migration scope:** only the listed keys are deleted. `general.workspaces`, `knowledgeBase.additionalRoots`, the optional `ai.*` keys and the optional infrastructure keys survive. `DEFAULT_CONFIG` cannot be changed through `merge()`'s shared references, because it no longer holds the five keys.
- **Rules of hooks:** `useEditorFontSize()` is the first statement in all six components, before `FilePreview`'s early return.
- **Live update:** `@monaco-editor/react` 4.7.0 calls `updateOptions(options)` in an effect keyed on the `options` prop once the editor is mounted (`dist/index.mjs`).
- **Leftover references:** none outside `REMOVED_KEYS` and the tests.
- **The AC-4 test:** meaningful as a guard. It would fail if the migration saved more often than it should.

| # | Finding | Resolution |
|---|---|---|
| 1 | minor: a hand-edited non-object section (`"scm": "x"`) made `k in values` throw, so `load()` fell back to the defaults for every setting | Fixed: the guard now checks `typeof values === 'object' && values !== null`. New test "a hand-edited non-object section does not discard the other settings (DC-0009)"; it failed with the old guard (checked by temporarily reverting) and passes now. |
| 2 | minor: Settings could save 30 (input min/max are only hints) while the editors render 14 | Fixed: Save stores `editorFontSize(draft.general.fontSize)`, so Settings and the editors agree. New test "saves an out-of-range font size as the size the editors use (DC-0009)"; it failed without the fix and passes now. |
| 3 | minor: for four editors the source test only checks that the hook is called, not that its value reaches `options` | Fixed: the source test also requires `fontSize` (or `fontSize: fontSize`) inside each editor's `options={{…}}`. |
| 4 | gate: verification.md incomplete | Completed here. |
| 5 | minor: `04-data-model.md` said every setting the cockpit no longer has is removed, which is broader than the code | Fixed: it now names the list (`REMOVED_KEYS` in `ConfigService`, plus unknown `infrastructure` keys). |

## Automated Evidence

- Ran 2026-12-11T14:35:49Z, after the review fixes (`evidence/last-run.json`), for the module developer-cockpit.
- `npm run typecheck`: exit 0 after 23 s.
- `npm test`: exit 0 after 105 s. 146 test files passed and 1 was skipped; 942 tests passed and 16
  were skipped.
- Policy check: 0 errors, 0 warnings (scope: changes since main).
- `node scripts/docs-check/docs-check.mjs`: 0 errors (T-5).

## Follow-ups

None.

## Verdict

Verdict: GOAL MET
