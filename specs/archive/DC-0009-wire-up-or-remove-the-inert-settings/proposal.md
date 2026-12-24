# Proposal — DC-0009: Wire up or remove the inert settings

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

Settings offers six personal settings that nothing reads. DC-0004 found them while documenting
Settings, and `spec/04-data-model.md` and `spec/03-views.md` now say they are "saved, no effect
yet":

| Setting | Settings control | What actually happens |
|---|---|---|
| `general.fontSize` (default 14, range 10–24) | General → Font Size | Every Monaco editor hard-codes `fontSize: 13`: `FilePreview`, `SpecEditor`, `DocumentEditor`, `RequestPanel`, `StepEditor`, `StoryEditor`. |
| `scm.autoFetch` (default on), `scm.fetchIntervalSeconds` (300) | SCM → Auto Fetch, Fetch Interval | `GitService` never runs `git fetch`. |
| `knowledgeBase.fileExtensions` (`.md`, `.mdx`) | Knowledge Base → File Extensions | `KbService` hard-codes `.md` and `.mdx`. |
| `knowledgeBase.excludePatterns` (`node_modules`, `.git`, `build`, `dist`) | Knowledge Base → Exclude Patterns | `KbService` skips dot-folders and `node_modules`; nothing else reads the list. |
| `specs.autoGenerate` (off) | Specs → Auto Generate on Save | Saving a contract never runs code generation. |

A user who changes one of these sees nothing happen, and the documentation has to warn about
each one. Doing nothing leaves six controls that mislead.

## What Changes

- **Font size is wired up.** Every Monaco editor uses `general.fontSize` from the loaded
  configuration instead of 13. Changing it in Settings and saving applies to editors without a
  restart. Out-of-range or missing values fall back to 14, and the 10–24 range is enforced on read.
  Because every saved `config.json` already holds 14, editors grow from 13 px to 14 px. That is
  the value Settings has shown all along.
- **The other five are removed:** `scm.autoFetch`, `scm.fetchIntervalSeconds`,
  `knowledgeBase.fileExtensions`, `knowledgeBase.excludePatterns` and `specs.autoGenerate`.
  - Their controls leave Settings.
  - Their fields leave `CockpitConfig` and `DEFAULT_CONFIG`.
  - `ConfigService.load()` drops them from an existing `config.json` and saves the file once. This
    follows the pattern it already uses for removed `infrastructure` keys, so old files keep loading
    and every other value is kept.
- `spec/03-views.md` (Settings table) and `spec/04-data-model.md` (`config.json` example and
  notes) describe the font size as working and no longer list the removed settings.

## Scope

### In scope

- Applying the font size to the Monaco editors, removing the five settings with load-time
  migration, and the two documentation updates.

### Out of scope

- Background `git fetch`. It would add network access, credential prompts and a timer to a view
  that today only reads. If wanted, it should come as its own feature with an explicit control.
- Configurable knowledge-base extensions or excludes. The knowledge base is OKF Markdown, and its
  layout is the project's (`cockpit.yaml`), not a personal setting. A project-level option can come
  later if a project needs it.
- Generating code on save. The project's `codegen` commands can be slow builds; the Contracts
  view's explicit Generate action stays the way to run them.
- Scaling the rest of the UI (sidebar, tables) with the font size. The setting is described as the
  editor font size.

## Acceptance Criteria

- **AC-1** — Given `general.fontSize` is 18 in the loaded configuration, when any of the six Monaco
  editors renders, then its options carry `fontSize: 18`. Given 5, 30, a non-number or a missing
  value, when it renders, then `fontSize` is 14.
- **AC-2** — Given Settings is open, when the user changes Font Size and saves, then an editor
  that is already mounted switches to the new size without a reload.
- **AC-3** — Given a `config.json` containing `scm.autoFetch`, `scm.fetchIntervalSeconds`,
  `knowledgeBase.fileExtensions`, `knowledgeBase.excludePatterns` and `specs.autoGenerate`, plus
  non-default values elsewhere, when `ConfigService.load()` runs, then:
  - the loaded config and the rewritten file contain none of the five keys;
  - every other value is kept, such as `scm.defaultBranch`, `knowledgeBase.rootPath` and
    `specs.openApiPaths`.
- **AC-4** — Given a `config.json` without any of the five keys, when `load()` runs, then the file
  is not rewritten because of them.
- **AC-5** — Given Settings is rendered, when its tabs are shown, then there is no Auto Fetch,
  Fetch Interval, File Extensions, Exclude Patterns or Auto Generate on Save control, and Font Size
  is still there.
- **AC-6** — Given `spec/03-views.md` and `spec/04-data-model.md`, when they are read, then
  neither names the five removed settings nor says "no effect yet". `03-views.md` describes Font
  Size as the editors' font size.
- **AC-7** — Given the change, when `npm run typecheck` and `npm test` run, then both pass.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None. `CockpitConfig` (IPC `config.load`/`save`) loses five fields that no consumer read; the renderer and main process ship together. |
| Data (tables, migrations) | `~/.developer-cockpit/config.json`: five keys are dropped on load, saved once. No other value changes. A downgrade simply refills them from the old defaults. |
| Events / Kafka topics | None |
| Consumers (oms-ui, downstream) | None. Users see editors at their saved font size (14 px by default, up from 13 px) and five fewer controls. |
| Knowledge base | `spec/03-views.md` Settings, `spec/04-data-model.md` `config.json` |

## Open Questions

- [resolved] For each setting, wire it up or remove it? → Assumption: wire up the font size, remove
  the other five, for the reasons under Out of scope. This is the main decision to review: if you
  want auto fetch, generate on save or the knowledge-base filters to work instead, say which at
  approval and I will reopen the proposal.
- [resolved] Font size default: keep 14 or change it to 13 to match today's editors? → Keep 14.
  Every existing `config.json` already holds 14, so changing the default would only affect fresh
  installs and make the two disagree.
- [resolved] Does removing the keys lose information? → Only the values of five settings that
  never had an effect. A downgrade refills them from the defaults. Assumption: this is acceptable
  under P-06, because the file keeps loading.
