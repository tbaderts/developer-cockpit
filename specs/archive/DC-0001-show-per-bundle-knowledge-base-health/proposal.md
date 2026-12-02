# Proposal — DC-0001: Show per-bundle knowledge base health

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The Knowledge Base view's Health panel (SPEC-0064, `KbHealthPanel.tsx`) runs the project's checker
(`knowledgeBase.checkScript`) on the main root only and shows one set of statistics and one flat
list of findings for the whole bundle. Since SPEC-0083 a project can list more Markdown folders
(`knowledgeBase.additionalRoots`, e.g. `openwiki` in the oms project), but the Health panel says
nothing about them, and it has no way to narrow the statistics or the findings to one bundle or
one folder.

The requester also cannot act on what the panel shows. On the oms knowledge base it lists 1 error
and 177 warnings (176 of them `OMS-DRIFT`) as one long list of rule codes and messages. The panel
gives no hint of what a rule means or how to clear it, so the requester had to ask. The fix for each
finding had to be worked out by reading the checker's source (screenshot of 2026-12-01: `OMS-SRC`,
`OMS-DEPRECATED`, `OMS-DRIFT`).

Doing nothing leaves the health check unusable as a triage tool: warnings pile up unread because a
whole-bundle list of 177 lines cannot be worked through folder by folder, and nobody knows the fix.

## What Changes

- The Health panel gets a **scope selector**: each bundle (the main knowledge base and every
  additional root, by its name) and, within the selected bundle, any of its folders (nested).
- **Per-scope statistics**: document count, counts by type, by status and by folder are shown for
  the selected bundle or folder, for every bundle, including additional roots.
- **Per-scope findings**: the error and warning lists, and the Errors / Warnings counts in the
  summary, only show findings for documents in the selected scope.
- The checker-only statistics (requirements by implementation and priority, review age, the drift
  note) are shown only when the scope is the whole main bundle, since the checker computes them for
  the whole bundle.
- **Rule help**: when the checker's JSON report describes its rules (new optional `rules` field:
  per rule code a short description and how to fix it), each rule group in the findings shows that
  text. Reports without it look as today.
- Rule groups with many findings start **collapsed** with their count, and expand on click.
- No **BREAKING** changes: IPC result types and `cockpit.yaml` only gain optional fields.

## Scope

### In scope

- Scope selector (bundle, folder) in the Health panel.
- Per-scope statistics for the main root and every additional root.
- Findings and summary counts filtered by scope.
- Showing rule help supplied by the checker's report; collapsing long rule groups.
- README section on the Health panel.

### Out of scope

- Running the checker on additional roots. Additional roots are free-form Markdown folders, not
  checker bundles (checking `openwiki` with the oms checker yields 350 errors that do not apply).
  Their scope shows statistics only, and says that they are not checked.
- Writing rule help into a particular project's checker (the oms `okf-check` change to emit `rules`
  is a follow-up ticket in that repository).
- Actions that change documents (e.g. "mark as reviewed" to clear a drift warning, moving a
  deprecated document). The panel stays read-only apart from the existing index fix.
- New checks or changes to what the checker reports.

## Acceptance Criteria

- **AC-1** — Given a knowledge base with a main root and an additional root `openwiki`, when the
  Health panel opens, then the scope selector lists both bundles by name, the main bundle is
  selected as a whole, and the selector offers the folders of the selected bundle (nested folders
  included).
- **AC-2** — Given the additional root `openwiki` with documents in two folders, when it is
  selected as the scope, then the Documents count, By type, By status and By folder statistics count
  only the documents of `openwiki` (navigation files index.md and log.md not counted).
- **AC-3** — Given a checker report with findings in folders `domain` and `ui`, when the folder
  `domain` of the main bundle is selected, then only the findings for files under `domain/`
  (subfolders included) are listed, the Errors and Warnings counts in the summary count only those,
  and the statistics count only documents under `domain/`.
- **AC-4** — Given the whole main bundle is selected, when the report is shown, then the
  requirements and review-age statistics are shown; given a folder or an additional bundle is
  selected, then they are not shown.
- **AC-5** — Given an additional bundle is selected, when the panel renders, then it shows that
  bundle's statistics and a note that the checker only checks the main knowledge base, and lists no
  findings.
- **AC-6** — Given a checker report whose `rules` field describes rule `OMS-DRIFT` with a fix text,
  when the findings are shown, then the `OMS-DRIFT` group shows that text; given a report without
  `rules`, then the groups show only the rule code, count and findings, as before.
- **AC-7** — Given a rule group with more than 10 findings, when the findings are shown, then the
  group shows its rule and count with its findings hidden, and clicking the group header shows them;
  a group with 10 or fewer findings is expanded.
- **AC-8** — Given a folder is selected, when a re-check finds that the folder no longer exists,
  then the scope falls back to the whole bundle that contained it and the panel shows that bundle's
  data.
- **AC-9** — Given the checker fails (missing script, or no JSON report), when the Health panel
  opens, then the checker's error is shown and the per-scope statistics are still shown.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none. IPC types in `src/shared/types/kb.ts` gain optional fields only (report `rules`; a per-bundle statistics shape) |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | project checkers may add the optional `rules` field to their `--json` report to get rule help |
| Knowledge base | README.md (Knowledge Base view: Health panel, the optional `rules` report field) |

## Open Questions

- [resolved] What is a "bundle"? → assumption: each knowledge root the cockpit shows (the main
  `knowledgeBase.root` and each `additionalRoots` entry), matching the Folders tree's sections.
- [resolved] Should the checker also run on additional roots? → assumption: no. They are not
  checker bundles; their scope gets statistics only (see Out of scope). An opt-in setting can be
  added later without breaking anything.
- [resolved] Where does the "how to fix" text come from, given the cockpit must stay
  project-neutral (P-01)? → assumption: from the checker's report (optional `rules` field), so the
  project that owns the rules also owns their help. Until the oms checker emits it, the oms
  knowledge base gets scoping and collapsing but no help text.
- [resolved] Where do per-folder statistics come from, since the checker reports whole-bundle
  totals only? → assumption: the cockpit counts the scanned documents' front matter (`type`,
  `status`) for the scope; the checker's own totals stay as they are for the whole main bundle.
- [resolved] Threshold for collapsing rule groups → assumption: more than 10 findings; easy to
  change.
