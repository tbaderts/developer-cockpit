# Proposal — DC-0004: Overhaul developer-cockpit documentation

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The ticket Goal asks for the cleanup that the OMS got in OMS SPEC-0117, applied to this repository:
a professional README with SVG graphics, an accurate `spec/` design series, no leftovers from the
move out of the OMS repository, and a structural documentation check in CI. Today:

- **`README.md`** (≈250 lines) is a dense reference manual. It has no picture at all, no
  architecture section, and no description of how main, preload and renderer fit together. Purpose,
  core features, run/build and `cockpit.yaml` are present but mixed with per-view details.
- **`spec/`** (11 documents, ≈4 600 lines, also the cockpit's own knowledge-base root in
  `cockpit.yaml`) is the OMS-era blueprint. A large part describes things that do not exist:
  - views that were never built: Flight Deck, Sessions, Reviews, SCM Browser, Workspace, Roadmap,
    Message Bus, Database, the Investigator, a plugin system, playbooks, missions;
  - OMS-specific behaviour that was removed when the cockpit became project-neutral (SPEC-0076):
    the API Explorer as an "OMS-aware console for oms-core", `OmsHttpService`, the fixed
    `oms-contracts`/`oms-core` Gradle codegen tasks, `infrastructure.omsCoreUrl`,
    `oms-knowledge-base/storyboards` as the default storyboard root, `oms-mcp-server`;
  - a REST + WebSocket server architecture and a "choose your stack" document (09) for a product
    that is an Electron app with typed IPC.
  - `spec/disclaim.txt` is a stray e-mail disclaimer from a bank, unrelated to the project.
- Nothing checks the documentation, so it drifted silently. `specs/project.md` and the
  architecture policies point readers at `spec/01 … 10` as "the original design", which sends
  agents and humans to wrong information.

Doing nothing means visitors on GitHub see a wall of text, and readers (including agents that use
`spec/` as the knowledge base) keep getting answers about features and OMS names that the code no
longer has.

## What Changes

- `README.md` is rewritten with a clear structure: overview, architecture, features (views),
  getting started (run, build, test, package), configuration with `cockpit.yaml`, documentation and
  development workflow. It embeds hand-written SVG diagrams committed to the repository: at least
  the architecture (main / preload / renderer, services, external systems and the project's files)
  and wireframe-style pictures of the main views. Per-view reference detail moves out of the README
  into `spec/` where it is still needed.
- `spec/` is reviewed document by document against the code:
  - what is still accurate is updated to the code;
  - what describes unbuilt features or the OMS is deleted, or folded into a surviving document;
  - `spec/README.md` indexes what remains, and `spec/disclaim.txt` is deleted.
- OMS leftovers in live documentation (README, `spec/`, `specs/project.md`,
  `specs/policies/architecture-policies.md`, `examples/cockpit.yaml`) are removed, except
  deliberate history pointers (cockpit tickets SPEC-0002 … SPEC-0085 live in the oms archive; the
  spec engine is installed from oms).
- A documentation check script (sibling of OMS `tools/docs-check`) enforces the structural rules
  below, has tests, and runs in CI as its own job.
- No runtime behaviour, IPC, settings or data change. Nothing is **BREAKING**.

## Scope

### In scope

- `README.md` and the SVG files it embeds.
- Every file under `spec/` (rewrite, fold, delete) and `cockpit.yaml` if the knowledge-base root
  moves.
- Outdated statements in `specs/project.md`, `specs/policies/architecture-policies.md` (prose
  only, no policy changes) and `examples/cockpit.yaml`.
- A documentation check script with tests, and a CI job that runs it.

### Out of scope

- Source code and behaviour. Where a document is wrong because the code is wrong, a follow-up
  ticket is raised instead.
- Files the spec engine installs from oms (`specs/README.md`, `specs/templates/`, `specs/tools/`,
  `.claude/skills/spec-*`, `.claude/agents/spec-reviewer.md`): they are overwritten on the next
  `spec install`; their OMS examples are fixed in oms.
- Archived tickets under `specs/archive/`: historical records.
- Test fixtures and e2e seeds that use OMS-like sample data (`test/fixtures/**`, `e2e/**`): they
  are test data, not documentation.
- `electron-builder.yml` → `appId: com.oms.developer-cockpit`: changing an installer's app id
  changes the identity of installed copies, so it is a packaging decision for a follow-up ticket.
- Raster screenshots, animated media, a documentation website.
- An MIT licence (DC-0005).

## Acceptance Criteria

- **AC-1** — Given the repository after this change, when the documentation check runs, then it
  finds in `README.md` the `##` sections Overview, Architecture, Features, Getting started,
  Configuration, Documentation and Development workflow, finds at least three repository-local
  `.svg` files embedded in it, and exits 0.
- **AC-2** — Given any `.svg` file embedded by `README.md` or by a document under `spec/`, when the
  documentation check reads it, then it is well-formed XML whose root is `<svg>` with a `viewBox`;
  it contains no `<script>`, `<foreignObject>`, `<image>`, `on…=` handler or non-fragment `href`;
  and it is legible in light and dark themes (an opaque full-size background `<rect>` as the first
  drawn element, or `@media (prefers-color-scheme: dark)` styles).
- **AC-3** — Given `README.md`, every Markdown file under `spec/`, `specs/project.md`,
  and `specs/policies/architecture-policies.md`, when the documentation check resolves every relative link and image target, then every target exists.
- **AC-4** — Given the live documentation (`README.md`, `spec/**/*.md`, `specs/project.md`,
  `specs/policies/architecture-policies.md`, `examples/cockpit.yaml`), when the documentation check
  searches it for the retired terms, then it finds none. The retired terms are at least
  `Flight Deck`, `Investigator`, `Message Bus`, `Roadmap`, `SCM Browser`, `oms-core`,
  `oms-contracts`, `oms-knowledge-base`, `oms-mcp-server`, `omsCoreUrl`, `OmsHttpService` and
  `UBS`, and `spec/disclaim.txt` does not exist.
- **AC-5** — Given every view the sidebar registers (`src/renderer/components/layout/Sidebar.tsx`),
  when the documentation check reads `README.md`, then each view's label appears in the Features
  section; and every `cockpit.yaml` top-level key of the zod schema in
  `src/shared/projectConfig.ts` appears in the Configuration section. A view or key added later
  without documentation fails the check.
- **AC-6** — Given `spec/README.md`, when the documentation check reads it, then it links every
  Markdown file in `spec/` and every link target exists; and `cockpit.yaml` → `knowledgeBase.root`
  names the folder that holds these documents.
- **AC-7** — Given fixture documents with a missing required section, a broken relative link, an
  SVG containing `<script>`, a retired term, or an undocumented sidebar view, when the documentation
  check runs on them, then it exits non-zero and each finding names the file and the rule. An
  automated test proves each case, and that a clean fixture exits 0.
- **AC-8** — Given a push to main or a pull request, when CI runs, then a job runs the
  documentation check, and a finding fails that job.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit (documentation, a check script and CI only) |
| Contracts (OpenAPI / Avro) | none (IPC types unchanged) |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none at runtime. Opening this repository in the cockpit shows the revised `spec/` as its knowledge base. |
| Knowledge base | `spec/` is the cockpit's own knowledge base: every page reviewed, outdated pages deleted or folded, index rewritten. `specs/project.md` "Where to read first" updated. |

## Open Questions

- [resolved] Should outdated `spec/` documents be rewritten to describe the current code, or
  deleted? → assumption: keep a document only if most of it describes what exists. Documents about
  unbuilt features (Flight Deck, Sessions, Reviews, Investigator, plugins, stack options,
  implementation phases) are deleted; any part that still holds (e.g. vision and principles, AI
  provider abstraction) is folded into a surviving document. Git history keeps the rest. The design
  lists each file's fate.
- [resolved] Should "future ideas" from the blueprint survive somewhere? → assumption: no separate
  roadmap document; each document may end with a short "Not included yet" list for its own area,
  as the README already does. Reversible from git history.
- [resolved] Should `spec/` be renamed (e.g. to `docs/`) to avoid confusion with `specs/`? →
  assumption: the design decides; if it moves, `cockpit.yaml`, `specs/project.md` and the policies'
  references move with it in this ticket.
- [resolved] Where does the documentation check live, and in what language? → assumption: a Node
  ES-module script in this repository (`scripts/`), with vitest tests so it also runs in
  `npm test`, and its own CI job, mirroring OMS `tools/docs-check` rules where they apply (no
  module/port/KB-coverage rules: this repository has one module).
- [resolved] "Professional look" cannot be fully tested automatically. → assumption: the ACs check
  structure, SVG validity and theme legibility; rendered previews of each SVG are attached as
  evidence and the requester judges the visual quality when reviewing.
- [resolved] Should `electron-builder.yml`'s `appId: com.oms.developer-cockpit` change? →
  assumption: not in this ticket (see Out of scope); a follow-up ticket is proposed in the
  verification.
