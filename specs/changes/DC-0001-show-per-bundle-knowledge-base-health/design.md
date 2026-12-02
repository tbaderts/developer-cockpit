# Design — DC-0001: Show per-bundle knowledge base health

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **Health panel** (SPEC-0064): `src/renderer/views/knowledge-base/KbHealthPanel.tsx`, opened from
  `KnowledgeBaseView.tsx` (centre view `health`). On mount it calls `window.cockpit.kb.health()`
  and renders a summary (Documents / Errors / Warnings), `StatTable`s from `report.stats` (by type,
  status, folder, requirements, review age) and findings grouped by rule (`groupFindings`), each
  finding a button that opens its document. Re-check and Fix indexes buttons.
- **Checker**: `src/main/services/OkfCli.ts` runs `knowledgeBase.checkScript <kbPath> --repo <ws> --json`
  without a shell and parses `KbHealthReport` (`src/shared/types/kb.ts`). It runs on the main root
  only; `kb:health` in `src/main/ipc/kb.ipc.ts` calls it, then rescans `KbService`. Finding `file`s
  are relative to the main bundle.
- **Knowledge bases** (SPEC-0083): `KbService` scans the main root and each additional root
  (documents of an additional root are `<name>/<path>`; `folder` is the `/`-separated folder,
  `root` for the main root's own files). `getBases()` returns `KbBase[]` (main first) whose
  `categories` are the folder tree with ids usable by `getDocuments`; an additional root's own
  root-level documents appear as a category `{ id: <name>, name: 'root' }`. `kb:getBases` exposes it.
- Closest example: `kb:getBases` (a `KbService` read method + IPC handler + preload + `ipc.ts` type,
  tested in `test/main/KbService.test.ts` and `test/main/kb.ipc.test.ts`), and the panel's own tests
  in `test/renderer/KbHealthPanel.test.tsx`.
- Read: `README.md` (Knowledge Base, `knowledgeBase` keys), `specs/project.md`,
  `specs/policies/architecture-policies.md`, the oms `tools/okf-check/README.md` (rule table, the
  `--json` report shape).

## Approach

```mermaid
sequenceDiagram
  participant P as KbHealthPanel
  participant Pre as preload
  participant I as kb.ipc
  participant S as KbService
  participant C as OkfCli
  P->>Pre: kb.getBases()
  P->>Pre: kb.health()
  Pre->>I: kb:health
  I->>C: report(kbPath)
  P->>Pre: kb.getScopeStats(scope)
  Pre->>I: kb:getScopeStats
  I->>S: getScopeStats(scope)
  S-->>P: { ok, stats }
```

Main process:
- `KbService.getScopeStats(scope: KbScope): KbScopeStats | null`: counts the scanned documents
  (navigation files left out) in the scope; `null` when the base or folder is unknown.
  - Base membership: a document belongs to additional root `r` when its `relativePath` starts with
    `r.name + '/'`; otherwise to the main base.
  - Folder match for folder id `F` within the base: `doc.folder === F`, or `doc.folder` starts with
    `F + '/'`, except for the two root entries (`root` in the main base, `<name>` in an additional
    root), which match only `doc.folder === F` (the base's own files).
  - `byType`: front matter `type` (trimmed string) or `Untyped`. `byStatus`: front matter `status`
    or `none`. `byFolder`: the first folder segment below the scope (base or folder); documents
    directly in the scope's folder count as `root`.
- New IPC `kb:getScopeStats` (scope validated: object with `base` a non-empty string, optional
  `folder` a non-empty string; anything else → `{ ok: false, message }`). Unknown scope →
  `{ ok: false, message: 'Unknown knowledge base or folder: …' }`. Errors are caught, logged
  `console.warn('[kb] …')` and returned as `{ ok: false, message }`; the handler never rejects.
- `KbHealthReport` gains optional `rules`; `OkfCli` passes the parsed JSON through unchanged.

Renderer (`KbHealthPanel.tsx`):
- New state `bases: KbBase[]`, `scope: KbScope` (default `{ base: bases[0].name }`), `scopeStats`.
  `check()` loads `getBases()` and `health()` independently (`Promise.allSettled`), so a checker
  failure still leaves the bases and the stats (AC-9).
- **Scope selector**: a `<select aria-label="Scope">` with one option per base (`<base> (all)`,
  value `base`), followed by its folders flattened depth-first and indented (`— domain/model`), value
  `base|folderId` (AC-1). Changing it sets `scope` and loads `getScopeStats(scope)`; a response for a
  scope that is no longer selected is ignored (stale guard: compare with a ref).
- After each re-check: if the selected folder is no longer in the selected base's tree (or the base
  is gone), the scope becomes that base as a whole (or the first base) (AC-8).
- **Summary and stat tables** use `scopeStats` (Documents, By type, By status, By folder) (AC-2).
  The requirement and review-age tables and the drift note are rendered only when the scope is the
  main base (`bases[0]`) as a whole (AC-4).
- **Findings** are filtered by scope with the same folder rule applied to `dirname(finding.file)`
  (`root` when the file has no `/`); for an additional base, no findings and the note
  "The checker only checks the main knowledge base (<name>)." (AC-3, AC-5). Errors / Warnings
  counts in the summary count the filtered findings.
- **Rule help**: under each group header, `report.rules?.[rule]` `description` and, as "How to fix:",
  `fix`, when they are non-empty strings; rendered as text (AC-6).
- **Collapsing**: a group with more than `COLLAPSE_OVER = 10` findings starts collapsed; its header
  is a `<button aria-expanded>` toggling it. Expanded state is per rule key and reset when the scope
  changes (AC-7).

What-Changes mapping: scope selector, per-scope stats, per-scope findings, checker-only stats → panel
+ `getScopeStats`; rule help → `rules` type + panel; collapsing → panel; README → P-09.

## Contract Changes

IPC types only (`src/shared/types/kb.ts`, `src/shared/types/ipc.ts`, `src/main/preload.ts`); all
additive.

```ts
// kb.ts
/** What the Health panel looks at: a knowledge base, or one folder (a category id from getBases) in it (DC-0001). */
export interface KbScope {
  /** KbBase.name */
  base: string;
  folder?: string;
}

/** Document counts of a scope; navigation files (index.md, log.md) not counted (DC-0001). */
export interface KbScopeStats {
  documents: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  /** First folder below the scope; `root` for documents directly in it. */
  byFolder: Record<string, number>;
}

export type KbScopeStatsResult = { ok: true; stats: KbScopeStats } | { ok: false; message: string };

/** Help a checker may give for its rules, by rule code (DC-0001). */
export interface KbRuleHelp {
  description?: string;
  fix?: string;
}

export interface KbHealthReport {
  concepts: number;
  errors: KbFinding[];
  warnings: KbFinding[];
  stats: KbStats;
  /** Optional: what each rule checks and how to fix a finding. */
  rules?: Record<string, KbRuleHelp>;
}

// ipc.ts, kb:
/** Document counts of one knowledge base or folder (DC-0001). */
getScopeStats(scope: KbScope): Promise<KbScopeStatsResult>;

// preload.ts
getScopeStats: (scope) => ipcRenderer.invoke('kb:getScopeStats', scope),
```

Checker `--json` report: optional top-level `rules: { "<RULE>": { "description": "…", "fix": "…" } }`.
Checkers that do not emit it are unaffected.

## Data & Persistence

None — no settings, `cockpit.yaml` keys or files are added; scope selection is not persisted.

## Events & Messaging

None — no events or messages; one new request/response IPC channel (above).

## Domain, State & Orchestration

Panel state: `loading → (report | error) + bases + scopeStats`. Scope validation and fallback:
- IPC: scope not an object, `base` not a non-empty string, or `folder` present but not a non-empty
  string → `{ ok: false, message: 'Invalid scope' }`; unknown base or folder → `{ ok: false,
  message: 'Unknown knowledge base or folder: <base>[/<folder>]' }`.
- Panel: `getScopeStats` returning `ok: false` shows the message in place of the stat tables; the
  findings still show. Selected folder missing after a re-check → scope becomes its base as a whole;
  base missing → first base.
- Stale responses: `getScopeStats` answers are applied only when their scope equals the current
  scope (ref).

## Alternatives & Decisions

- **Decision — cockpit counts per-scope statistics from scanned front matter.** Alternative: run the
  checker on each folder, or ask the checker for per-folder stats. Rejected: the checker's rules are
  relative to the bundle (running it on a subfolder gives wrong findings), it is not a checker for
  additional roots, and asking every project's checker for a new output is a larger contract. The
  counts are simple (type, status, folder) and already scanned by `KbService`. Consequence: the
  Documents / By type / By status / By folder tables come from the cockpit's scan even for the whole
  main base (instead of `report.stats`); the checker's requirement and review-age stats stay as they
  are.
- **Decision — rule help comes from the checker's report (optional `rules`).** Alternative: a
  `cockpit.yaml` map of rule help, or hard-coded help for known rules. Rejected: hard-coding violates
  P-01; a `cockpit.yaml` map duplicates what the checker owns and drifts from it.
- **Decision — additional roots are not checked.** Alternative: run the checker on every root.
  Rejected: additional roots are free-form Markdown (the oms checker reports 350 inapplicable errors
  on `openwiki`). An opt-in can be added later as an optional key.
- **Decision — a native `<select>` for the scope.** Alternative: a tree picker. Rejected: more code
  and a new component for the same choice; the indented option list shows nesting well enough.
- No new dependency, no build change.
- **Changed during implementation (review):** the stale-response guard is a request counter, not a
  comparison of scope keys, because two requests for the same scope (a re-check while one is pending)
  could otherwise land out of order; and the stored stats carry the scope they were asked for, so the
  previous scope's counts are not shown next to the new scope's findings while its stats load.

## Risks & Mitigations

- **Counts differ from the checker's** (e.g. Documents 211 from the checker vs the scan): both leave
  out index.md and log.md; tests pin the cockpit's rule. The checker's `concepts` is not shown.
- **Folder-prefix false matches** (`domain` vs `domain-old`): match on `F + '/'`, tested.
- **Windows paths**: finding files and folder ids are `/`-separated (the checker and `KbService`
  both normalise); `dirname` is done with string ops on `/`, not `path`.
- **Stale scope responses** when switching fast: ref guard, tested.
- **Untrusted rule help text** from an external process: rendered as React text, never HTML; non-string
  values ignored.
- **Large finding lists**: collapsing keeps the initial DOM small.

## Test Strategy

| AC | Level (unit / web-mvc / integration / e2e) | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"lists each knowledge base and its nested folders in the scope selector" | options for main and `openwiki`, nested folder options, main base selected |
| AC-2 | unit (node) | test/main/KbService.test.ts#"getScopeStats counts the documents of an additional root" | documents/byType/byStatus/byFolder for `openwiki` only, index.md not counted |
| AC-2 | unit (node) | test/main/kb.ipc.test.ts#"kb:getScopeStats returns the counts, and ok false for an unknown or invalid scope" | handler result, invalid input never rejects |
| AC-3 | unit (node) | test/main/KbService.test.ts#"getScopeStats of a folder includes its subfolders and not a same-prefix sibling" | `domain` includes `domain/model`, excludes `domain-old`; `root` only the base's own files |
| AC-3 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"a folder scope lists only its findings and counts" | findings under `domain/` only, summary Errors/Warnings filtered |
| AC-4 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"requirement and review-age stats show only for the whole main base" | tables present for main base, absent for folder and additional base |
| AC-5 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"an additional base shows its stats and says it is not checked" | stats shown, note shown, no findings |
| AC-6 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"shows the checker's rule help, and nothing without it" | description + fix text under the group; absent without `rules` |
| AC-7 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"collapses a rule group with more than 10 findings" | 11 findings hidden with count, shown after click, `aria-expanded`; 10 expanded |
| AC-8 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"falls back to the whole base when the selected folder disappears" | after Re-check with folder gone, selector value is the base, stats for the base |
| AC-9 | unit (jsdom) | test/renderer/KbHealthPanel.test.tsx#"shows the checker error and still the scope stats" | `health` rejects → alert shown and stat tables shown |

Existing `KbHealthPanel.test.tsx` tests get `getBases` / `getScopeStats` mocks; their assertions on
the stat tables are updated to the scope stats.

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | no rule codes or project names in `src/`; rule help comes from the checker's report; `noProjectSpecifics` test runs |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | comply | the panel only reads; the existing index fix is unchanged |
| P-03 | The renderer reaches the system only through preload IPC | comply | new `kb:getScopeStats` via preload, typed in `ipc.ts`; no Node imports in the renderer |
| P-04 | External commands run without a shell, with validated arguments | comply | no new command; `OkfCli` unchanged (execFile); the scope argument is validated in the handler and is never a command argument |
| P-05 | IPC handlers resolve to typed results and never throw | comply | `kb:getScopeStats` returns `KbScopeStatsResult`, catches and logs `[kb]`; the panel shows the checker error and keeps the stats |
| P-06 | Settings and contracts evolve compatibly | comply | only new types, a new channel and an optional `rules` field; no settings or `cockpit.yaml` changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | every AC mapped above to vitest tests in `test/main/` and `test/renderer/`, written before the code |
| P-08 | Simplicity and dependencies | comply | no new dependency; native select; counts from the existing scan |
| P-09 | Documentation follows behaviour | comply | README Knowledge Base section: Health panel scope, per-scope stats, collapsed groups, the optional `rules` report field |

## Knowledge Base Updates

- `README.md`, Knowledge Base section: the Health panel's scope selector (knowledge base or folder),
  which statistics are per scope and which only for the whole main knowledge base, that additional
  roots are not checked, collapsed rule groups, and the checker's optional `rules` field
  (`{ "<RULE>": { "description", "fix" } }`) for rule help.
