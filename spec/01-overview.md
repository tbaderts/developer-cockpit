# 01 · Overview

## What the cockpit is

The Developer Cockpit is a desktop workbench for spec-driven development. It brings together, in
one window, what a developer otherwise keeps in many tools:

- **Plan**: spec tickets through proposal, design, plan, implement and verify, with their gates,
  approvals and evidence; requirements and storyboards.
- **Build**: contracts, code generation, an API console, Git status, branches and CI runs.
- **Understand**: the project's Markdown knowledge base, with search, health checks and an AI chat
  that cites its sources.
- **Run**: local Docker containers, a local Kubernetes cluster, and the project's services and
  metrics.

It is an Electron app for one developer on their own machine. It works on the Git repository it is
opened on (the *workspace*), and reads what is specific to that project from a `cockpit.yaml`
in that repository.

## Goals

| # | Goal | How the cockpit meets it |
|---|---|---|
| G1 | One window for the daily loop | 16 views in five groups, a command palette (Ctrl/Cmd+K), signals from every view in the status bar. |
| G2 | Project-neutral | Nothing in the code names a project. Paths, commands, APIs and services come from `cockpit.yaml` (policy P-01, checked by `test/main/noProjectSpecifics.test.ts`). |
| G3 | Files are the source of truth | Tickets, documents, requirements, storyboards and contracts are files in the repository, reviewed in Git. The cockpit keeps no database; personal settings are JSON files in `~/.developer-cockpit/`. |
| G4 | The project's tools stay authoritative | The spec workflow runs through the project's own spec CLI, and the knowledge-base checks through its own checker. The cockpit calls them and shows the result, so the CLI, CI and the cockpit always agree. |
| G5 | Live | A file watcher pushes changes to the views within about a second; polling views (Builds, Docker, Kubernetes, Monitoring) refresh on their own. |
| G6 | Safe by default | Infrastructure views only read. Commands run without a shell. Requests that change something on a remote host ask first. Secrets are encrypted with the OS account. |
| G7 | AI where it helps, optional everywhere | The AI Assistant, the knowledge-base chat and storyboard assists use a provider you configure. Without one, every other feature works. |

## Design principles

- **Call, don't reimplement.** Where the project has a tool (spec CLI, knowledge-base checker,
  code generators), the cockpit runs it and shows its output instead of copying its rules.
- **Typed seams.** The renderer reaches the system only through the preload bridge
  (`window.cockpit.*`), whose shapes live in `src/shared/types/`. Every main-process service
  returns a typed result and never throws across IPC; the view shows the reason.
- **Read first, act with intent.** Views of external systems read. The few writes (saving a stage
  document, a contract or a storyboard; Git branch actions; sending an API request) are explicit
  user actions, with confirmation where they reach beyond the workspace.
- **Progressive disclosure.** Overviews first (Dashboard, the storyboard strip, monitoring tiles),
  detail on selection.
- **Plain files, small diffs.** Writes change only what was edited (a ticked task's marker, the
  changed front-matter keys of a storyboard step), so every change is a reviewable diff.

## Non-goals

| Non-goal | Why |
|---|---|
| Replace the IDE | The cockpit edits documents, contracts and storyboards, not source code. |
| A hosted or multi-user service | It is a local tool; nothing listens beyond the loopback interface. |
| Run CI/CD or operate clusters | It reads CI runs, containers and pods; it does not start, scale or delete them. |
| Production observability | Monitoring is for the services you run locally or in a dev environment; use Grafana and friends for history and alerting. |
| A plugin system | New views are added in the code, following the existing view pattern (see [02 · Architecture](02-architecture.md)). |

## Where to go next

- [02 · Architecture](02-architecture.md): how the app is built.
- [03 · Views](03-views.md): what each view shows and does.
- [04 · Data model](04-data-model.md): the files the cockpit reads and writes, and `cockpit.yaml`.
