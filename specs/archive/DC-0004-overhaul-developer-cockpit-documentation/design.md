# Design — DC-0004: Overhaul developer-cockpit documentation

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

This ticket changes documentation, adds a documentation checker and a CI job. No code under `src/`
changes. The situation today:

- **`README.md`** (≈250 lines). It has no images and no architecture section. Sections: Views,
  Getting started, The project file, Builds, Docker, Kubernetes, Monitoring, API Explorer, Knowledge
  server, Spec workflow, Other environment variables, Design documents. The per-view sections are
  accurate reference text (they were written by DC-0001 … DC-0003 and SPEC-0076 … SPEC-0085).
- **Views** are declared once in `src/renderer/stores/navigation.ts` → `NAV_ITEMS`
  (`{ id, label, group, icon }`, rendered by `Sidebar.tsx`). There are 16: Dashboard, Spec Tickets,
  Contracts, API Explorer, Git Overview, Branch Manager, Builds, Knowledge Base, Requirements,
  Storyboards, File Explorer, Docker, Kubernetes, Monitoring, AI Assistant, Settings.
- **`cockpit.yaml` schema**: `src/shared/projectConfig.ts` → `projectConfigSchema = z.object({…})`
  with the top-level keys `project`, `knowledgeBase`, `specs`, `codegen`, `watch`, `links`,
  `storyboards`, `apiExplorer`, `monitoring`, each at two-space indent.
- **`spec/`** (the cockpit's own knowledge base: `cockpit.yaml` → `knowledgeBase.root: spec`).
  The documents and what is still true in each:

  | File | Lines | State against the code |
  |---|---|---|
  | `README.md` | 21 | Index of a "generic blueprint … on any stack". Wrong framing. |
  | `01-vision.md` | 90 | Goals and principles partly hold (filesystem-first, project-neutral, AI optional, non-goals). Personas and conventions name Flight Deck, missions, playbooks, review reports, `<module>/specs/`. |
  | `02-information-architecture.md` | 149 | Layout, sidebar, status bar, command palette hold. The view list names Flight Deck, Sessions, Reviews, SCM Browser, Workspace, Roadmap, Message Bus, Database, and calls Contracts and API Explorer OMS-specific. |
  | `03-features.md` | 952 | §1 Dashboard/Spec Tickets holds (accurate, detailed). Contracts and API Explorer describe the OMS version (fixed Gradle tasks, oms-core console, Orders tab). §2–6, 9, 13, 14 describe unbuilt views. KB, Requirements, File Explorer partly hold. Settings lists sections that do not exist. |
  | `04-backend-services.md` | 528 | A REST server with 18 services; most do not exist. Real services (`src/main/services/`, `src/main/ai/`, `src/main/storyboards/`) are partly covered, with OMS details (`OmsHttpService`, fixed codegen, legacy path migration). |
  | `05-data-model.md` | 519 | `config.json` example has `scm`, `messageBus`, `database`, `omsCoreUrl`; `secrets.env`, missions, roadmap, query history, review reports do not exist. The spec-ticket model (§3) and the KB front matter (§4) hold. |
  | `06-realtime.md` | 279 | A `/ws` protocol with subscribe/unsubscribe and session input. The real thing is a loopback broadcast server (`src/main/websocket/server.ts`, `WS_HOST 127.0.0.1`) plus the renderer event bus. |
  | `07-ai-integration.md` | 588 | Says itself that most is deferred (Investigator, single-turn buttons, CLI sessions). The delivered part (adapters over the Vercel AI SDK + MCP, AI Assistant loop, usage tracking, KB chat) is only partly described. |
  | `08-extension-points.md` | 375 | Plugin system, SCM/MessageBus/Database adapters, custom playbooks, profiles: none exist. |
  | `09-tech-stack-options.md` | 271 | Web vs Electron vs Tauri choice: decided long ago (Electron). |
  | `10-implementation-guide.md` | 298 | Phased build plan and bootstrap prompt for a project that is built. |
  | `11-storyboards.md` | 500 | Accurate in substance (SPEC-0014 and later). OMS leftovers: the example in `oms-knowledge-base/…`, the default root `oms-knowledge-base/storyboards` (now from `cockpit.yaml` → `storyboards.roots`, default `<knowledge base>/storyboards`), `oms-mcp-server`. |
  | `disclaim.txt` | 4 | A bank's e-mail disclaimer. Unrelated. |

- **Other live docs**: `specs/project.md` points at `spec/01-vision.md … spec/10-implementation-guide.md`.
  `specs/policies/architecture-policies.md` mentions "`spec/` design documents" only in general
  terms. That stays true, and the hooks block edits to the policies anyway. `examples/cockpit.yaml`
  is project-neutral already (Acme Shop).
- **CI**: `.github/workflows/ci.yml` has the jobs `typecheck`, `unit-tests`, `perf-tests` (needs
  unit-tests) and `build` (needs typecheck, unit-tests), all on `windows-latest` with Node 22.
- **Closest example**: OMS `tools/docs-check/docs-check.mjs` (SPEC-0117, read in full). It is a
  single ES-module script with a JSON config, prints `ERROR <file> [<RULE>]: <message>`, and exits
  0, 1 or 2. Its rules SECTIONS, SVG-COUNT, SVG-RULES, LINKS and RETIRED apply here as they are.
  MODULE-LINKS, PORT, PORT-CLASH and KB-COVERAGE do not apply, because this repository has one
  module and no services. Its only dependency (`js-yaml`) is used for front matter and ports, which
  are not needed here. The repository-wide sibling test is `test/main/noProjectSpecifics.test.ts`
  (P-01), a vitest test that reads source files.

## Approach

### 1. Documentation checker: `scripts/docs-check/` (AC-1 … AC-8)

- `scripts/docs-check/docs-check.mjs`: a port of the OMS script with **no dependencies** (Node
  built-ins only). It exports `checkRepo(root, config)`, `svgProblems(text)`, `navLabels(text)` and
  `schemaKeys(text)` for the tests. Its CLI is `node scripts/docs-check/docs-check.mjs [--root
  <dir>] [--config <file>]`, with exit codes 0 (clean), 1 (findings) and 2 (usage or config error).
- `scripts/docs-check/docs-check.config.json`:
  ```json
  {
    "readme": {
      "file": "README.md",
      "minSvg": 3,
      "sections": ["Overview", "Architecture", "Features", "Getting started", "Configuration", "Documentation", "Development workflow"]
    },
    "views": { "source": "src/renderer/stores/navigation.ts", "section": "Features" },
    "configKeys": { "source": "src/shared/projectConfig.ts", "section": "Configuration" },
    "docsIndex": { "dir": "spec", "index": "spec/README.md", "cockpitYaml": "cockpit.yaml" },
    "svgDocs": ["README.md", "spec/*.md"],
    "linkChecked": ["README.md", "spec/**/*.md", "specs/project.md", "specs/policies/architecture-policies.md"],
    "liveDocs": ["README.md", "spec/**/*.md", "specs/project.md", "specs/policies/architecture-policies.md", "examples/cockpit.yaml"],
    "retiredTerms": ["Flight Deck", "Investigator", "Message Bus", "Roadmap", "SCM Browser", "oms-core", "oms-contracts", "oms-knowledge-base", "oms-mcp-server", "omsCoreUrl", "OmsHttpService", "UBS", "secrets.env", "missions.json", "Tauri"],
    "absent": ["spec/disclaim.txt"]
  }
  ```
- **Rules** (file and rule in every finding):
  - `MISSING`: the README, a `source`, the index or `cockpit.yaml` does not exist.
  - `SECTIONS`: each required `##` section exists (case-insensitive prefix match, as in OMS).
  - `SVG-COUNT`: the README embeds at least `minSvg` distinct repository-local `.svg` files
    (`![…](x.svg)` or `<img src="x.svg">`).
  - `SVG-RULES`: unchanged from OMS `svgProblems`. It applies to every SVG embedded by a `svgDocs`
    file, so the README's and `spec/`'s images are covered.
  - `LINKS`: every relative link or image target in `linkChecked` files exists. Anchors, URLs and
    code are ignored.
  - `RETIRED`: no `retiredTerms` entry in `liveDocs`. The match is case-sensitive, with OMS word
    boundaries, line by line.
  - `ABSENT`: every `absent` path does not exist.
  - `VIEWS`: every `label: '…'` in the `NAV_ITEMS` array of `views.source` appears verbatim in the
    README's `## Features` section text.
  - `CONFIG-KEYS`: every top-level key of `projectConfigSchema = z.object({ … })` in
    `configKeys.source` appears as `` `key` `` in the README's `## Configuration` section.
    - Top-level keys are lines matching `/^  ([a-zA-Z]+):/` between that line and the closing
      `});` at column 0.
  - `INDEX`: `spec/README.md` links every `*.md` file directly in `spec/` (except itself), and
    `cockpit.yaml` → `knowledgeBase.root` (read with a line regex on the `knowledgeBase:` block)
    equals `docsIndex.dir`.
- The `views` and `configKeys` parsers read source text with regexes, because a plain Node script
  cannot import TypeScript. A vitest test guards them: it compares `navLabels(text)` with the
  imported `NAV_ITEMS` labels and `schemaKeys(text)` with `Object.keys(projectConfigSchema.shape)`.
  If someone reformats the source so the regex misses, that test fails.
- **Tests**: `test/docs/docsCheck.test.ts` (vitest, node environment, picked up by
  `test/**/*.test.ts` and so by `npm test` and `spec verify`). Fixture trees go in
  `test/fixtures/docs-check/<case>/`. The minimal-but-valid tree `valid/` exits 0. The failing
  cases copy it and break one thing each.
- **CI**: a new job `docs` in `ci.yml`:
  ```yaml
  docs:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: node scripts/docs-check/docs-check.mjs
  ```
  It needs no `npm ci` (no dependencies), so it is fast and independent. A finding exits 1 and fails
  the job (AC-8). The checker's own tests run in the existing `unit-tests` job.
- `scripts/docs-check/README.md`: usage and the rule table, with a "Writing a diagram that passes"
  section, as in OMS.

### 2. `README.md` rewrite (AC-1, AC-5)

New outline. Every fact comes from the current README, `package.json`, `NAV_ITEMS`,
`projectConfig.ts` and the code.

1. Title, one-line tagline, and a banner SVG (`spec/images/banner.svg`).
2. `## Overview`: what it is (a desktop workbench for spec-driven development, project-neutral
   through `cockpit.yaml`) and the core feature bullets.
3. `## Architecture`: `spec/images/architecture.svg` and 5–6 bullets.
   - The renderer (React, zustand) calls preload IPC (`window.cockpit.*`).
   - The main process holds the services, `execFile` CLIs and the watcher.
   - The loopback event WebSocket.
   - External systems: git, docker, kubectl, the spec CLI, GitHub API, AI providers, MCP knowledge
     server, Prometheus.
   - The project's files and `cockpit.yaml`, and the personal settings.
   - A link to `spec/02-architecture.md`.
4. `## Features`: the views table by group, with every `NAV_ITEMS` label, plus two wireframe SVGs:
   - `spec/images/view-dashboard.svg`;
   - `spec/images/view-spec-tickets.svg`.
   - Per-view detail links to `spec/03-views.md`.
5. `## Getting started`: requirements, `npm install`, `dev`, `build`, `package`, `test`,
   `typecheck`, `test:e2e`. Then how the workspace is chosen (selector, Settings,
   `COCKPIT_WORKSPACE_ROOT`).
6. `## Configuration`: `cockpit.yaml`, with the section table naming every top-level key in
   backticks, validation, trust, and a link to `examples/cockpit.yaml`. It also covers personal
   settings and the environment variables table.
7. `## Documentation`: `spec/` and its index, `specs/project.md`, `examples/`.
8. `## Development workflow`: the spec workflow (`specs/`, DC tickets, the engine from oms, older
   tickets in the oms archive), CI jobs, `npm test`/typecheck, and the docs check.

The long reference sections move to `spec/03-views.md` unchanged in substance: Builds, Docker,
Kubernetes, Monitoring, API Explorer, Knowledge server and KB health, and the workspace-selector
detail.

### 3. SVG diagrams (AC-1, AC-2)

- They live in `spec/images/`, so the README and `spec/` documents share them and relative links
  work both on GitHub and in the cockpit's KB viewer.
- The files:
  - `banner.svg`: name, tagline and four view chips, about 1200×240;
  - `architecture.svg`: three Electron layers, services grouped by area, external systems and the
    project files;
  - `view-dashboard.svg`: a wireframe of KPI tiles, the stage donut, Your turn, and the ticket table;
  - `view-spec-tickets.svg`: a wireframe of switcher, stage progress, document tabs and the gate rail;
  - `view-knowledge-base.svg`: a wireframe of tree, document, TOC and the chat panel. It is
    embedded in `spec/03-views.md`, and optionally in the README.
- **House style**, following OMS `.github/readme/*.svg`:
  - `viewBox`, `role="img"` and an `aria-label`;
  - a white full-size rounded-corner background `<rect>` as the first drawn element. This satisfies
    the theme rule. Rounded corners still cover the box: `rx` does not matter to the check, but the
    rect must be at x=0, y=0 with full width and height.
  - font stack `Segoe UI, Inter, Helvetica, Arial, sans-serif`;
  - slate `#334155` text, and one accent per group:
    - Development blue `#2563EB`;
    - Source Control violet `#7C3AED`;
    - Knowledge teal `#0F766E`;
    - Infrastructure amber `#D97706`;
    - System slate;
  - arrow `<marker>`s in `<defs>`;
  - no fonts, images or links from outside the file.
- Wireframes are stylised. They use the real labels and layout of the view, not pixel copies.

### 4. `spec/` restructure (AC-3, AC-4, AC-6)

The folder name stays `spec/` (see Decisions). The new set describes the cockpit as it is:

| New file | Built from | Content |
|---|---|---|
| `README.md` | rewritten | What `spec/` is (the cockpit's design and reference documents, also its own knowledge base), and a table linking every document. |
| `01-overview.md` | `01-vision.md` | Purpose, goals that hold (project-neutral, filesystem-first, read-only infrastructure, AI optional, local-only), design principles, non-goals. No personas tied to unbuilt views. |
| `02-architecture.md` | `02-information-architecture.md` §1, 4; `04-backend-services.md`; `06-realtime.md`; `09` (one line: why Electron) | Electron layers. Window layout (sidebar groups, status bar, command palette, workspace selector). The real service catalogue as a table: service, file, responsibility, the CLIs or APIs it calls. The IPC pattern (`src/shared/types/ipc.ts`). The event WebSocket and the renderer event bus. The file watcher events. Error handling (P-05 typed results). `architecture.svg`. |
| `03-views.md` | `03-features.md` §1, 7, 8, 10, 15 (revised), and the README per-view sections | One section per `NAV_ITEMS` view, in sidebar order. Contracts and API Explorer are described generically (`specs.openApiPaths`, `codegen`, `apiExplorer.apis`), and so is Settings as it is. Embeds the view SVGs. |
| `04-data-model.md` | `05-data-model.md` §1 (revised), 3, 4, 7; README configuration detail | What the cockpit reads and writes:<br>• the personal `config.json` keys that exist (read from `ConfigService`, `src/shared/types/config.ts`);<br>• `ci-token.json`, the AI key store and `api-explorer-history.json`;<br>• `.http` templates;<br>• the spec-ticket folder model;<br>• KB front matter;<br>• the requirements model;<br>• `cockpit.yaml` (key reference, pointing at `examples/cockpit.yaml`). |
| `05-ai.md` | `07-ai-integration.md` (delivered parts only) | AI provider adapters (`src/main/ai/adapters.ts`, Vercel AI SDK), keys (`KeyStore`), the AI Assistant tool loop and MCP tools (`McpToolRegistry`), usage tracking, KB chat and the knowledge server. A short "Not included" list: the investigator, per-view AI buttons and CLI sessions. |
| `06-storyboards.md` | `11-storyboards.md` | As today, minus the OMS leftovers: a neutral example, roots from `cockpit.yaml`, no `oms-mcp-server`, and §14 History dropped. |

- **Deleted**:
  - `08-extension-points.md`: no plugin system or adapters. Theming and keyboard shortcuts that
    exist go to `03-views.md`/`02-architecture.md`.
  - `09-tech-stack-options.md`
  - `10-implementation-guide.md`
  - `disclaim.txt`
  - the old numbered files that were renamed above
- **Verification of content**: while writing, each claim is checked against the source file it
  names (service, IPC channel, config key, default value). Where the code and the old document
  disagree, the code wins. Where the code looks wrong, a follow-up is noted in verification.md and
  the document describes the code.
- **Ticket references** (`SPEC-0014`, `DC-0003` …) are kept only where they explain a decision. They
  are not retired terms.

### 5. Other live docs (AC-3, AC-4)

- `specs/project.md` → "Where to read first": `spec/README.md` and the new file names; mention
  `scripts/docs-check/`. Under "Tests", add that `test/docs/` holds the docs-check tests.
- `cockpit.yaml`: the comment and `knowledgeBase.root: spec` stay (the folder keeps its name). The
  comment's "(SPEC-0086)" stays.
- `examples/cockpit.yaml`: already neutral. It is in `liveDocs` so it stays neutral.

## Contract Changes

None. No IPC type, settings field or `cockpit.yaml` key changes. The checker only reads
`navigation.ts` and `projectConfig.ts`.

## Data & Persistence

None. There are no settings or file formats to migrate. Deleted documents stay in git history.

## Events & Messaging

None. No events or watcher changes.

## Domain, State & Orchestration

None. There is no runtime behaviour. The checker's findings are its only "state": every rule
appends `{ file, rule, message }`, the list is sorted, and the exit code is 1 when it is non-empty.

## Alternatives & Decisions

- **Decision: keep the folder name `spec/`.**
  - Alternative: rename it to `docs/`, to avoid confusion with `specs/`.
  - Rejected because:
    - `architecture-policies.md` names "`spec/` design documents", and policies are protected from
      agent edits;
    - archived tickets link `spec/…` paths;
    - the README and `spec/README.md` explain the difference in one sentence.
  - Reversible later with a rename ticket.
- **Decision: a zero-dependency Node script under `scripts/docs-check/`, ported from OMS.**
  - Alternative 1: a vitest-only check, which needs `npm ci` in CI and runs on every unit-test
    change.
  - Alternative 2: a TypeScript script, which needs a build step or `tsx`.
  - Alternative 3: a dependency such as markdownlint or remark-lint. It does not cover the SVG,
    view or config-key rules, and P-08 asks for no new dependency.
  - Chosen: no new npm dependency (P-08). The CI job needs no install.
- **Decision: the views and config keys are read from source by regex, guarded by a test.**
  - Alternative: import the TS modules from the check. That is not possible from a plain Node
    script without a loader.
  - The guard test makes a parser miss fail loudly, not pass silently.
- **Decision: SVGs in `spec/images/`.**
  - Alternative: `.github/readme/`, as in OMS. Rejected because `spec/` documents embed the same
    files, and the KB viewer resolves images relative to the knowledge base.
- **Decision: delete the unbuilt-feature documents instead of marking them "future".**
  - The proposal resolved this. Git history keeps them.
- **Decision: retired terms include `Roadmap`, `Investigator`, `Tauri`.**
  - Before adding a term, check that nothing current uses it as a word: no view, no service, no
    setting. If a term turns out to be needed in a legitimate sentence (for example "Not included:
    the investigator" in lowercase), the case-sensitive match lets the lowercase form through.
    `05-ai.md` writes "investigator" in lowercase for that reason.
- No build change other than the CI job. No new dependency.

## Risks & Mitigations

- **Documents describe behaviour wrongly.** Each claim in the rewritten documents is checked
  against the named source file. The spec-reviewer reviews `spec/` against the code at verify time.
- **Regex parsers drift from the source.** The guard tests compare them with the imported
  `NAV_ITEMS` and `projectConfigSchema.shape`.
- **SVG renders badly on GitHub.** Keep to plain shapes and text, with no CSS features GitHub's
  image proxy strips. Render each SVG to PNG at verify time with Playwright's Chromium (or
  Electron's) in a scratch script, and attach the PNGs as evidence.
- **Windows line endings** in the parsed sources. Split with `/\r?\n/` and run every regex on
  normalised text. A test fixture uses CRLF.
- **A broken link in the KB viewer** that GitHub would resolve, or the reverse. Only plain relative
  paths are used. The LINKS rule checks them on disk.
- **Deleting content someone relies on.** `specs/project.md` and the archived tickets keep working
  (archives are history). The proposal approval covered the deletion list's principle, and git
  history keeps every file.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (repo) | `test/docs/docsCheck.test.ts#the repository passes docs-check` | `checkRepo(<repo root>, config)` returns no errors. The config requires the seven README sections and `minSvg: 3`. Running the CLI on the repository exits 0. |
| AC-1 | unit | `test/docs/docsCheck.test.ts#SECTIONS and SVG-COUNT flag a README without them` | A fixture without `## Architecture`, and with two SVGs, yields `SECTIONS` and `SVG-COUNT` for `README.md`. |
| AC-2 | unit | `test/docs/docsCheck.test.ts#svgProblems accepts the house style and rejects unsafe SVGs` | The repository's SVGs pass. Cases each produce a problem: `<script>`, `<foreignObject>`, `<image>`, `onload=`, an external `href`, no `viewBox`, malformed XML, a transparent first rect. `@media (prefers-color-scheme: dark)` passes. |
| AC-3 | unit | `test/docs/docsCheck.test.ts#LINKS reports a broken relative link` | A fixture `spec/x.md` with `[a](missing.md)` yields `LINKS`. Anchors, URLs and links in code are ignored. |
| AC-4 | unit | `test/docs/docsCheck.test.ts#RETIRED and ABSENT report retired terms and forbidden files` | A fixture with "Flight Deck" in `spec/01-overview.md` and a `spec/disclaim.txt` yields `RETIRED` (with the line) and `ABSENT`. The repository run (AC-1 test) proves the real docs have none. |
| AC-5 | unit | `test/docs/docsCheck.test.ts#VIEWS and CONFIG-KEYS report undocumented views and keys` | A fixture whose `navigation.ts` has a label missing from Features, and whose `projectConfig.ts` has a key missing from Configuration, yields one `VIEWS` and one `CONFIG-KEYS` finding. |
| AC-5 | unit | `test/docs/docsCheck.test.ts#the source parsers match the real NAV_ITEMS and schema` | `navLabels(read(navigation.ts))` equals `NAV_ITEMS.map(i => i.label)`. `schemaKeys(read(projectConfig.ts))` equals `Object.keys(projectConfigSchema.shape)`. |
| AC-6 | unit | `test/docs/docsCheck.test.ts#INDEX reports an unindexed document and a wrong knowledge-base root` | A fixture with `spec/07-extra.md` not linked from `spec/README.md`, and `cockpit.yaml` `root: docs`, yields two `INDEX` findings. |
| AC-7 | unit | `test/docs/docsCheck.test.ts#the CLI exits 1 with file and rule, 0 when clean, 2 on bad usage` | Spawns `node scripts/docs-check/docs-check.mjs --root <fixture>`: the `valid` fixture gives exit 0; a broken fixture gives exit 1 and an `ERROR <file> [<RULE>]:` line; an unknown argument gives exit 2. The per-rule tests above cover the missing-section, broken-link, `<script>`, retired-term and undocumented-view cases. |
| AC-8 | unit (repo) | `test/docs/docsCheck.test.ts#CI runs docs-check in its own job` | Parses `.github/workflows/ci.yml` (with the `yaml` package already in dependencies). Job `docs` exists, triggers on push to main and on pull_request, and has a step `run: node scripts/docs-check/docs-check.mjs` with no `continue-on-error`. That the job fails on a finding follows from the exit code 1 proven in AC-7. |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | No `src/` change. The checker's config names repository paths only. `noProjectSpecifics.test.ts` still runs. The documents drop OMS names (RETIRED rule). |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view changes. |
| P-03 | The renderer reaches the system only through preload IPC | n/a | No renderer code changes. `02-architecture.md` documents the rule. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No `src/` code runs commands. The test spawns `node` with an argument list (`execFileSync`), not a shell. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC changes. |
| P-06 | Settings and contracts evolve compatibly | n/a | No settings, `cockpit.yaml` or IPC type changes. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Every AC maps to a test in `test/docs/docsCheck.test.ts`. The fixture tests are written before the checker, and the repository test before the documents are fixed. |
| P-08 | Simplicity and dependencies | comply | No new npm dependency (zero-dependency script, `yaml` already present for the CI test). One CI job added, justified in Decisions. |
| P-09 | Documentation follows behaviour | comply | This ticket is the documentation. VIEWS and CONFIG-KEYS make undocumented views and `cockpit.yaml` keys fail CI from now on. |

## Knowledge Base Updates

The cockpit's own knowledge base is `spec/`:

- `spec/README.md`: rewritten index.
- `spec/01-overview.md` … `spec/06-storyboards.md`: new or rewritten, as in Approach §4.
- `spec/02-information-architecture.md`, `03-features.md`, `04-backend-services.md`,
  `05-data-model.md`, `06-realtime.md`, `07-ai-integration.md`, `08-extension-points.md`,
  `09-tech-stack-options.md`, `10-implementation-guide.md`, `11-storyboards.md`, `01-vision.md` and
  `disclaim.txt`: deleted. Their surviving content is folded into the new files.
- `spec/images/*.svg`: new diagrams.
- `specs/project.md`: "Where to read first" and "Tests" updated.
