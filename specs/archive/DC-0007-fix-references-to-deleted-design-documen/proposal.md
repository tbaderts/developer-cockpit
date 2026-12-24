# Proposal — DC-0007: Fix references to deleted design documents

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

DC-0004 replaced the old `spec/` series (01-vision … 11-storyboards) with six documents. The
documentation check (`scripts/docs-check`) keeps Markdown links valid, but it does not read source
comments, and comments still point at documents a reader cannot find:

- `src/main/services/ci/CiProvider.ts:5` refers to `spec/08-extension-points.md §1.1`, which was
  deleted.
- Eleven comments in the storyboard code refer to "source-spec §N": `assets.ts`,
  `checkStoryboards.ts`, `EvidenceService.ts`, `LinkIndexService.ts`, `StoryboardAiService.ts`,
  `StoryboardExportService.ts`, `svgSafety.ts`, and `ids.ts`, `labels.ts`, `mermaid.ts` and
  `validate.ts` in `src/shared/storyboards/`. "source-spec" is the requirements file of SPEC-0014,
  which lives in the oms repository's spec archive, not here. Its section numbers differ from
  `spec/06-storyboards.md`, which now describes what is built.
- `specs/README.md:97` (this repository's copy of the workflow guide) ends the Spec Tickets
  paragraph with "See `spec/03-features.md` §1 in the cockpit's repository". That file is now
  `spec/03-views.md` → Spec Tickets.

A reader who follows these pointers finds nothing, or the wrong section. Nothing stops new ones
appearing, because no check reads comments.

This copy of `specs/README.md` belongs to this repository. The engine's `install` writes it only
when it is missing, and `install --check` does not compare it (it checks 16 engine files). So the
fix here is durable. The same sentence in the engine's source, `oms/specs/README.md`, is the oms
repository's to fix.

## What Changes

- `CiProvider.ts` points at `spec/02-architecture.md` (services table: "`CiProvider` is the seam
  for other providers") instead of the deleted `spec/08-extension-points.md §1.1`.
- The eleven "source-spec §N" comments point at the matching section of
  `spec/06-storyboards.md`, written as `spec/06-storyboards.md §N`. The section numbers are
  remapped to that document; for example, AI assists become §9 and the CI gate §10.
- `specs/README.md` points at `spec/03-views.md` (Spec Tickets).
- A new test reads every source and documentation file outside `spec/` (`src/`, `e2e/`,
  `scripts/`, `test/` except fixtures, `specs/README.md`, `specs/project.md`) for references of the
  form `spec/<name>.md`, optionally followed by `§N`. It fails when the file does not exist, when
  the section number is not a heading of that file, or when a comment still says "source-spec".

Comments and one document only; no behaviour changes.

## Scope

### In scope

- The comment and README fixes above, and the reference test.

### Out of scope

- The engine's source copy in oms (`oms/specs/README.md:97`): a one-line ticket in the oms
  repository.
- References in `specs/archive/` and in tickets in `specs/changes/`: they are history and describe
  the repository as it was.
- References to tickets (`SPEC-0014`, `DC-0003`) in comments: ticket ids stay valid through the
  archives.
- Test fixtures that name `spec/` files on purpose (`test/fixtures/docs-check/`).

## Acceptance Criteria

- **AC-1** — Given the repository, when the reference test scans `src/`, `e2e/`, `scripts/`,
  `test/` (excluding `test/fixtures/`), `specs/README.md` and `specs/project.md`, then every
  `spec/<name>.md` reference names a file that exists under `spec/`.
- **AC-2** — Given a reference with a section, such as `spec/06-storyboards.md §7.5`, when the test
  checks it, then that file has a heading numbered `7.5`.
- **AC-3** — Given the same files, when the test scans them, then none mentions "source-spec".
- **AC-4** — Given a sample text that references a missing file, a missing section or
  "source-spec", when the test's scanner reads it, then it reports each with its file and line.
- **AC-5** — Given `CiProvider.ts` and the eleven storyboard files, when they are read, then each
  points at `spec/02-architecture.md` or the matching `spec/06-storyboards.md §N` (AC-1 and AC-2
  prove the targets exist).

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none |
| Knowledge base | `specs/README.md` (one link); no `spec/` document changes |

## Open Questions

- [resolved] The goal names only `spec/` files. Should the "source-spec §N" comments be fixed too?
  → assumption: yes. They are the same kind of dangling pointer to a design document this
  repository does not contain, and leaving them would not meet "no source comment refers to a
  spec/ file that no longer exists" in spirit.
- [resolved] Does fixing `specs/README.md` here fight the engine? → No. It is not an engine file:
  `install` never overwrites it and `--check` ignores it.
- [deferred] Fixing the engine's own `oms/specs/README.md` → safe to defer to an oms ticket. It
  affects only new installs, and this repository's copy is fixed here.
- [resolved] Should the reference check go into `scripts/docs-check` instead of a test? →
  assumption: a vitest test. It reads source files, which docs-check deliberately does not, and
  `spec verify` and CI already run it. This is easy to move later.
