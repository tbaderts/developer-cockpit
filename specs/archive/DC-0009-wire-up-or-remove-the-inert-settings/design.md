# Design — DC-0009: Wire up or remove the inert settings

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

**The config shape.** Personal settings are `CockpitConfig` (`src/shared/types/config.ts`) with
`DEFAULT_CONFIG`. `ConfigService.load()` (`src/main/services/ConfigService.ts:118-143`) merges the
saved `config.json` over the defaults. It already drops `infrastructure` keys the cockpit no longer
has (lines 127-130) and saves the file once when it dropped any. The test
`test/main/ConfigService.test.ts` › "keeps custom contract paths and drops the removed API URL
setting" proves this. That is the pattern to follow for the removal.

**The renderer.** The renderer holds the loaded config in `useConfigStore`
(`src/renderer/stores/config.ts`). `saveConfig` sets the new config in the store, so subscribers
re-render after a save. `FilePreview` already reads `general.theme` from the store this way.

**The six Monaco editors.** Each passes `fontSize: 13` in its `options`:

| Editor | Where |
|---|---|
| `FilePreview` | `views/file-explorer/FilePreview.tsx:69` |
| `SpecEditor` | `views/specs-editor/SpecEditor.tsx:89` |
| `DocumentEditor` | `views/spec-tickets/DocumentEditor.tsx:65` |
| `RequestPanel` | `views/api-explorer/RequestPanel.tsx:120` |
| `StepEditor` | `views/storyboards/StepEditor.tsx:257` |
| `StoryEditor` | `views/storyboards/StoryEditor.tsx:79` |

`@monaco-editor/react` calls `editor.updateOptions` when the `options` prop changes, so a new
`fontSize` reaches a mounted editor on re-render.

**The inert settings.**
- Settings: General has Font Size (lines 150-160); SCM has Auto Fetch and Fetch Interval (177-194);
  Knowledge Base has File Extensions and Exclude Patterns (296-315); Specs has Auto Generate on Save
  (459-468).
- `fontSize` is the only one of the six read anywhere besides Settings and the defaults. The test
  `ConfigService.test.ts:34` writes `autoGenerate` into a saved fixture.

**Documentation:** `spec/03-views.md` Settings (lines 468-482) and `spec/04-data-model.md`
`config.json` (lines 70-117).

## Approach

1. **The font size value.** In `src/shared/types/config.ts`, add constants and a pure function:
   - `EDITOR_FONT_SIZE = { min: 10, max: 24, fallback: 14 }`;
   - `editorFontSize(value: unknown): number`, which returns the value when it is an integer in
     range, and 14 otherwise (NaN, a string, a missing value, 5 or 30).

   Settings' input keeps `min={10} max={24}`, and its `|| 14` fallback uses the constant.
2. **Hook `useEditorFontSize()`** in `src/renderer/hooks/useEditorFontSize.ts`:
   `useConfigStore((s) => editorFontSize(s.config.general.fontSize))`. It is a selector, so editors
   re-render only when the effective size changes.
3. **The six editors** call the hook and pass `fontSize` instead of `13`. Nothing else in their
   options changes.
4. **Removing the five settings.**
   - `ScmConfig` loses `autoFetch` and `fetchIntervalSeconds`; `KnowledgeBaseConfig` loses
     `fileExtensions` and `excludePatterns`; `SpecsConfig` loses `autoGenerate`. Their
     `DEFAULT_CONFIG` entries go too.
   - Settings loses the five controls and their handlers.
   - `ScmConfig` keeps only `defaultBranch`.
5. **The load-time migration.**
   - In `ConfigService`, a constant lists the removed keys:
     ```ts
     const REMOVED_KEYS = {
       infrastructure: [],
       scm: ['autoFetch', 'fetchIntervalSeconds'],
       knowledgeBase: ['fileExtensions', 'excludePatterns'],
       specs: ['autoGenerate'],
     };
     ```
   - `load()` deletes those keys from the merged sections and counts them with the existing
     `removed` infrastructure keys. The file is saved once when anything was removed, as today. A
     file without them is not rewritten (AC-4).
   - The existing infrastructure rule stays as it is: it drops any key not in the defaults, minus
     the optional ones.
6. **Documentation.**
   - `spec/03-views.md` Settings table:
     - General: "font size of the editors (10–24 px, default 14; applies when saved)";
     - SCM: default branch and the CI token;
     - Knowledge Base: root path and Storyboards;
     - Specs: the OpenAPI and Avro paths.
   - `spec/04-data-model.md`: remove the five keys from the JSON example, and replace the "nothing
     reads them yet" bullet with one that says `general.fontSize` is the editor font size (10–24,
     out-of-range values read as 14). Also say that keys the cockpit no longer has are dropped from
     the file when it loads.

Mapping from What Changes: "Font size is wired up" is steps 1-3; "The other five are removed" is
steps 4-5; the documentation bullet is step 6.

## Contract Changes

`CockpitConfig` travels over IPC (`config.load` / `config.save`) between the main process and the
renderer, which ship together. Five fields are removed, and no code reads them (typecheck proves
it). The `config.json` file format is handled in Data & Persistence. No IPC channel or result type
changes otherwise.

## Data & Persistence

`~/.developer-cockpit/config.json`: the five keys are dropped on the first load after the upgrade,
and the file is saved once.
- **Kept:** every other key and value, including unknown optional ones such as
  `knowledgeBase.additionalRoots` and `general.workspaces`. Only the listed keys are deleted.
- **Rollback:** an older cockpit merges its defaults over a file without the keys and fills them
  in (autoFetch true, interval 300, `.md`/`.mdx`, the four excludes, autoGenerate false). The only
  thing lost is the user's own values for settings that never had an effect, as accepted in the
  proposal.

## Events & Messaging

None — no events change. A font-size change reaches editors through the config store, not the
WebSocket.

## Domain, State & Orchestration

None — no state machine or orchestration changes. The only validation rule is `editorFontSize()`:
an integer from 10 to 24, otherwise 14.

## Alternatives & Decisions

- **Decision: drop the removed keys from an explicit list, not every unknown key.** A generic
  "not in defaults" rule, like the one for infrastructure, would also delete optional keys that
  have no default (`knowledgeBase.additionalRoots`, `general.workspaces`). That is the SPEC-0085
  failure that P-06 warns about. An explicit list deletes only what this ticket removes.
- **Decision: the hook reads the store directly; no shared `<CockpitEditor>` wrapper.** A wrapper
  would also centralise the other options, but the six editors' options differ (read-only, line
  numbers, wrap, tab size). One hook call per editor keeps each diff to two lines.
- **Decision: clamp on read, not only in the Settings input.** A hand-edited `config.json` can hold
  any value, and Monaco would render 200 px text. The pure function is shared, so Settings and the
  editors agree.
- **Decision: keep the default at 14** (proposal, Open Questions).
- **Decision: AC-1 test layout.**
  - Pure tests for `editorFontSize`.
  - A render test of `FilePreview` and `DocumentEditor`, with a Monaco mock that records its
    `options`.
  - A source test that every `<Editor` in `src/renderer` takes `fontSize` from
    `useEditorFontSize()` and that no numeric `fontSize:` literal remains.

  Rendering all six editors would need six sets of store and IPC fixtures for the same two-line
  change. The source test covers every editor, and the two render tests prove the hook reaches
  Monaco.
- No new dependencies or build changes (P-08).

## Risks & Mitigations

- **A user's other settings are lost by the migration.** Mitigation: only listed keys are deleted.
  The AC-3 test seeds non-default values in every touched section, plus `additionalRoots` and
  `workspaces`, and checks that they survive in memory and on disk.
- **An editor misses the hook.** Mitigation: the source test fails on any numeric `fontSize`
  literal, and on any file that renders `<Editor` without `useEditorFontSize`.
- **Existing tests that write the removed keys.** `ConfigService.test.ts:34` writes
  `autoGenerate: false` and expects `config.specs` to equal it unchanged. The expectation now
  becomes the input without `autoGenerate`. The test's intent (custom paths are kept) is unchanged.
- **Monaco not applying `updateOptions` live.** This is the library's documented behaviour. The
  AC-2 test proves the new `options` prop is passed after a save, and verification includes a
  manual check in the running app if feasible.

## Test Strategy

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | unit | `test/shared/editorFontSize.test.ts` › "accepts 10–24 and falls back to 14" | 18→18, 10→10, 24→24; 5, 30, 13.5, NaN, '18', undefined → 14 |
| AC-1 | component | `test/renderer/editorFontSize.test.tsx` › "FilePreview and DocumentEditor pass the configured font size" | with `general.fontSize` 18 in the store, the mocked Monaco records `options.fontSize === 18`; with 30, 14 |
| AC-1 | source | `editorFontSize.test.tsx` › "every Monaco editor takes its font size from the setting" | each `src/renderer` file containing `<Editor` imports and calls `useEditorFontSize`; no `fontSize: <number>` remains in `src/renderer/views`; exactly the six files listed |
| AC-2 | component | `editorFontSize.test.tsx` › "a saved font size reaches a mounted editor" | render `FilePreview` at 14, call `saveConfig` with 20 (IPC mocked), and the same mounted editor's latest `options.fontSize` is 20 |
| AC-3 | unit (fs) | `test/main/ConfigService.test.ts` › "drops the removed settings and keeps the rest (DC-0009)" | a saved file with the five keys and non-default other values loads without the keys; the file on disk lacks them; `defaultBranch`, `rootPath`, `additionalRoots`, `openApiPaths` and `workspaces` survive |
| AC-4 | unit (fs) | `ConfigService.test.ts` › "a file without removed settings is not rewritten (DC-0009)" | the bytes and mtime of the file are unchanged after `load()` |
| AC-5 | component | `test/renderer/SettingsView.test.tsx` › "offers no inert settings (DC-0009)" | across the General, SCM, Knowledge Base and Specs tabs: no Auto Fetch, Fetch Interval, File Extensions, Exclude Patterns or Auto Generate on Save label; Font Size present |
| AC-6 | doc | `test/docs/settingsDocs.test.ts` › "the settings documents match the config shape (DC-0009)" | `03-views.md` and `04-data-model.md` contain none of the five key names, the five control names or "no effect yet"; `03-views.md` mentions the editors' font size |
| AC-7 | build | `npm run typecheck`, `npm test` via `spec verify` | both exit 0 |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | No project names or paths are added; the font size and the removals are generic. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | comply | No new actions. Removing auto fetch keeps Git Overview read-only. |
| P-03 | The renderer reaches the system only through preload IPC | comply | The font size comes from the config store, which loads through `window.cockpit.config`. No new channels. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No external commands are added. Auto fetch and generate-on-save, which would have added some, are removed instead. |
| P-05 | IPC handlers resolve to typed results and never throw | comply | `config.load` keeps its never-throws `try/catch`; the migration runs inside it. |
| P-06 | Settings and contracts evolve compatibly | comply | Existing files keep loading. Removed keys are dropped deliberately from an explicit list, and every other key (including optional ones without defaults) is kept, as the AC-3 test proves. No new field is required. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | The tests in Test Strategy are written first and fail on today's code (literal 13, the five keys kept, the five controls shown, the docs saying "no effect yet"). |
| P-08 | Simplicity and dependencies | comply | One pure function, one hook, a removal list. No dependencies or wrappers. |
| P-09 | Documentation follows behaviour | comply | `spec/03-views.md` and `spec/04-data-model.md` are updated in the same ticket and guarded by the AC-6 test. |

## Knowledge Base Updates

- `spec/03-views.md` Settings: font size described as the editors' font size; the removed
  controls taken out of the table.
- `spec/04-data-model.md` `config.json`: the five keys removed from the example; a note on the font
  size range and on dropping removed keys at load.
