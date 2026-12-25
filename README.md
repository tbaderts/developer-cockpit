<p align="center">
  <img src="spec/images/banner.svg" alt="Developer Cockpit: a desktop workbench for spec-driven development, configured per project by cockpit.yaml" width="100%">
</p>

<p align="center">
  <a href="https://github.com/tbaderts/developer-cockpit/actions/workflows/ci.yml"><img src="https://github.com/tbaderts/developer-cockpit/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <img src="https://img.shields.io/badge/Electron-34-47848F" alt="Electron 34">
  <img src="https://img.shields.io/badge/React-19-61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6" alt="TypeScript 5">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green" alt="License: MIT"></a>
</p>

## Overview

The Developer Cockpit is a desktop app that puts a project's daily development loop in one window:
spec tickets moving through proposal, design, plan, implement and verify; the knowledge base,
requirements and storyboards; contracts and an API console; Git, branches and CI runs; local Docker
containers, a local Kubernetes cluster and the project's services and metrics; and an AI assistant.

It knows nothing about any particular project. What it shows comes from a `cockpit.yaml` in the
project's repository: where the knowledge base lives, which contracts and APIs exist, which code
generators to run, which services to monitor.

**Core features**

- **Spec-driven workflow.** A dashboard of every ticket, and a workspace that runs the project's own
  spec CLI: gates checked live as you edit, approvals, tasks, evidence, signals in every view.
- **Knowledge in one place.** Browse and search Markdown knowledge bases, check their health, chat
  with them (citations open the source), and walk requirements and storyboards.
- **Contracts and APIs.** Edit OpenAPI and Avro files, run the project's generators, send requests
  built from the schemas, keep `.http` templates and a history.
- **Source control and CI.** Status, diffs, log and branches, plus GitHub Actions runs with a job
  graph and CI dots on branches and commits.
- **Infrastructure, read-only.** Containers with stale-image detection, pods and their logs, service
  health tiles and Prometheus panels.
- **Safe by design.** Commands run without a shell, secrets are encrypted with your OS account, and
  nothing listens beyond `127.0.0.1`.

## Architecture

![Architecture: the renderer talks to the main process only through the preload bridge; the main process reads the project's files, runs CLIs and calls external systems](spec/images/architecture.svg)

- **Electron, three layers.** The React renderer is sandboxed and reaches the system only through
  `window.cockpit.*`, a typed preload bridge over IPC (`src/shared/types/ipc.ts`).
- **Main-process services** (`src/main/services/`, `src/main/ai/`, `src/main/storyboards/`) do all
  file, process and network work. They return typed results and never throw across IPC.
- **The project's tools stay authoritative.** The spec CLI, the knowledge-base checker and the code
  generators are called, never reimplemented, so the cockpit, the terminal and CI agree.
- **Live updates.** A file watcher and Electron messages push changes to the views within about
  a second.
- **The window shows only the cockpit.** Links in documents and diagrams open in your browser, and only
  `http` and `https` addresses are opened.
- **Two kinds of configuration.** The project's `cockpit.yaml` (committed) and your personal
  settings in `~/.developer-cockpit/`.

Details: [spec/02-architecture.md](spec/02-architecture.md).

## Features

Sixteen views in five sidebar groups. Each is described in [spec/03-views.md](spec/03-views.md).

| Group | View | What it does |
|---|---|---|
| Development | Dashboard | KPI tiles, tickets per stage, what needs you, the activity feed and the ticket table |
| | Spec Tickets | One ticket through proposal → design → plan → implement → verify: documents, live gate, actions, tasks, verify progress, evidence |
| | Contracts | Edit OpenAPI and Avro files, browse the domain model, run the project's code generators |
| | API Explorer | The operations of the project's OpenAPI specs, requests built from the schemas, `.http` templates, history |
| Source Control | Git Overview | Branch, ahead/behind, changed files with diffs, the commit log |
| | Branch Manager | Local and remote branches; check out, create, delete |
| | Builds | GitHub Actions runs, a job graph per run, steps and failed-job logs |
| Knowledge | Knowledge Base | Folders or types tree, rendered Markdown with Mermaid, search, health checks, AI chat. Only YAML front matter is read; other files are left out with a warning in the log |
| | Requirements | Capabilities, use cases, functional and non-functional requirements, actors |
| | Storyboards | End-to-end journeys with sketches, prose, data, alternate paths and evidence; presentation and exports |
| | File Explorer | The workspace's files, read-only; paths and links that lead outside the workspace are refused |
| Infrastructure | Docker | Containers, stats and logs; image age and outdated images |
| | Kubernetes | A local cluster, read-only: pods, deployments, services, pod logs |
| | Monitoring | Health tiles for the project's services and metric panels |
| System | AI Assistant | An agent with knowledge-base search and MCP tools |
| | Settings | Personal settings, AI keys, the CI token, the project file's status |

<table>
  <tr>
    <td width="50%"><img src="spec/images/view-dashboard.svg" alt="Dashboard: KPI tiles, ticket progress donut, Your turn, activity and the ticket table"></td>
    <td width="50%"><img src="spec/images/view-spec-tickets.svg" alt="Spec Tickets: stage progress, document tabs with tasks, and the gate and actions rail"></td>
  </tr>
  <tr>
    <td align="center"><sub>Dashboard</sub></td>
    <td align="center"><sub>Spec Tickets</sub></td>
  </tr>
</table>

## Getting started

Requirements: Node.js 22 or later and Git. Optional: Docker for the Docker view, `kubectl` and a
local cluster for the Kubernetes view, the `gh` CLI for CI access without a saved token.

```bash
npm install
npm run dev          # Vite + Electron with hot reload
npm run build        # production build into dist/
npm run package      # installers into release/ (electron-builder)
npm test             # unit and component tests (Vitest)
npm run typecheck    # both tsconfig projects
npm run test:e2e     # Playwright against the built app
```

Pick the project to work on in the workspace selector (the project name at the right of the
status bar). The switch needs no restart and is remembered. `COCKPIT_WORKSPACE_ROOT=/path/to/project`
sets the workspace for one run. With neither, the cockpit uses the Git repository its own code sits
in, which in a development checkout (`npm run dev`) is the cockpit's repository.

## Configuration

### The project file: `cockpit.yaml`

Put a `cockpit.yaml` at the root of the project's repository and commit it. Every section is
optional; without the file the cockpit starts with empty defaults and Settings says where to add
it. [`examples/cockpit.yaml`](examples/cockpit.yaml) is a complete, commented example, and
[spec/04-data-model.md](spec/04-data-model.md#cockpityaml) lists every key with its default.

| Section | Used by | Keys |
|---|---|---|
| `project` | Titles, workspace selector, AI prompts | `name`, `description` |
| `knowledgeBase` | Knowledge Base, Requirements, KB chat | `root` (default `knowledge-base`), `additionalRoots`, `checkScript`, `stateDiagramDoc`, `serverUrl` |
| `specs` | Spec Tickets, Contracts | `cli` (default `specs/tools/spec.mjs`), `openApiPaths`, `avroPaths` |
| `codegen` | Contracts → Code Generation | list of `{ id, name, description, cwd, command, windowsCommand?, inputs? }`; `command` is an argument list run without a shell |
| `watch` | Live refresh | extra folders to watch |
| `links` | Help menu, Monitoring header | list of `{ label, url }` |
| `storyboards` | Storyboards | `roots` (default `<knowledge base>/storyboards`), `library` |
| `apiExplorer` | API Explorer | `templateSources` (`.http` files), `apis` (list of `{ name, spec, baseUrl }`) |
| `monitoring` | Monitoring | `intervalSeconds`, `prometheusUrl`, `services`, `panels` |

The file is validated when it is read and re-read when it changes. Problems are reported with
their path (for example `monitoring.services[2].check.url: Must be an http(s) URL`) in Settings and
in the Monitoring view.

**Trust.** `cockpit.yaml` decides what the cockpit runs and calls: the code-generation commands,
the spec CLI and the checker script, and the hosts it monitors and sends requests to. Opening a
repository with the cockpit is like running its build: only open repositories you trust.

### Personal settings

Theme (Light, Dark, Matador, Jurassic, Abyss, Sandstone, or System to follow the desktop), AI provider,
the workspace list and Docker and Kubernetes options are yours, in
`~/.developer-cockpit/config.json`, edited in Settings. AI keys and the CI token are stored next to
it, encrypted with your OS account. Settings that `cockpit.yaml` states are shown read-only.

| Environment variable | Effect |
|---|---|
| `COCKPIT_WORKSPACE_ROOT` | Workspace for this run only; switching in the selector is refused while it is set |
| `COCKPIT_CONFIG_DIR` | Folder of the personal settings instead of `~/.developer-cockpit` |
| `COCKPIT_STORYBOARDS_ROOTS`, `_ENABLED`, `_WRITABLE`, `_MAX_SOURCE_BYTES`, `_MAX_ASSET_BYTES` | Storyboard overrides |
| `COCKPIT_DEVTOOLS` | `1` opens the developer tools at start |

## Documentation

| Where | What |
|---|---|
| [spec/](spec/README.md) | Design and reference: [overview](spec/01-overview.md), [architecture](spec/02-architecture.md), [views](spec/03-views.md), [data model](spec/04-data-model.md), [AI](spec/05-ai.md), [storyboards](spec/06-storyboards.md). Also the cockpit's own knowledge base when you open this repository in it. |
| [examples/cockpit.yaml](examples/cockpit.yaml) | A complete project file to copy. |
| [specs/](specs/README.md) | The spec workflow: tickets (`DC-nnnn`), templates, the CLI. |
| [specs/policies/architecture-policies.md](specs/policies/architecture-policies.md) | The rules every change is designed and verified against. |
| [specs/project.md](specs/project.md) | The repository guide for agents: structure, closest examples, tests. |

## Development workflow

Changes go through the spec workflow, in this repository as in the projects the cockpit opens:

1. `node specs/tools/spec.mjs new "<title>"` (or **New ticket** in the cockpit) creates a ticket
   in `specs/changes/`.
2. Proposal, design and plan are written and pass their gates; the proposal needs a human approval.
3. Implementation is test-first: each task has a verify check, and every acceptance criterion maps
   to a test.
4. `spec verify` runs the module checks (`npm run typecheck`, `npm test`) and records evidence;
   `spec archive` closes the ticket.

The workflow engine is installed from the oms repository
(`node ../oms/specs/tools/spec.mjs install . --check` reports whether it is current). Cockpit
tickets from before this repository existed (SPEC-0002 … SPEC-0085) are in the oms archive.

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every push to `main` and
every pull request: typecheck, unit tests, perf tests, a production build, and the documentation
check, which keeps this README and [spec/](spec/README.md) in step with the code (every view and
every `cockpit.yaml` key documented, links and diagrams valid). Run it locally with
`node scripts/docs-check/docs-check.mjs`; see [scripts/docs-check](scripts/docs-check/README.md).

## License

[MIT](LICENSE) © 2026 Toni Badertscher. You may use, copy, modify and distribute the code,
provided the copyright notice and the licence text stay in copies.
