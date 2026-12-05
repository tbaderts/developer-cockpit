# Proposal — DC-0003: Show CI workflow runs and job graph

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The cockpit's Source Control group (Git Overview, Branch Manager; `GitService`) only knows the
local repository: status, diffs, log and branch operations. What happens after a push — whether
the CI workflow for a branch is queued, running, passed or failed, and which job broke — is
invisible, so the developer leaves the cockpit for the provider's web UI. In a spec-driven workflow
that is the evidence that matters most at the verify stage: "the branch is green".

The original design already planned this (`spec/03-features.md` §5 *SCM Browser → Pipelines*,
`spec/08-extension-points.md` §1.1 `SCMAdapter` with `listPipelines` / `getPipelineJobs` /
`getJobLog`), but it was never built. The cockpit already derives the GitHub `owner/name` of the
workspace from its `origin` remote (`WorkspacesService.githubRepo`, DC-0002) and renders Mermaid
diagrams with zoom and full screen (`MermaidDiagram`), so the step to a CI view is small.

Doing nothing keeps CI status out of the cockpit and leaves the planned pipelines view unbuilt.
Goal (ticket.md): *"Add something that gives information about git actions & builds, maybe with
some graph that displays the tasks and progress."*

## What Changes

- New **Builds** view in the Source Control group listing the workspace repository's CI workflow
  runs (GitHub Actions first): workflow name, branch, commit, event, status/conclusion, start time
  and duration; filterable to the current branch.
- Selecting a run shows its **job graph**: a Mermaid flowchart with one node per job, edges from
  the workflow's `needs:` dependencies, and each node styled by status (queued, in progress,
  success, failure, cancelled, skipped); plus a per-job list of steps with status and duration, and
  progress as "n of m jobs finished".
- For a failed job, the view shows the **tail of its log** (last lines).
- While the selected run, or any listed run, is queued or in progress, the view **refreshes
  automatically**; once all are finished it stops polling.
- **Status badges**: Branch Manager rows and Commit Log entries show the conclusion of the latest
  run for that branch / commit, when one is known.
- **CI token**: Settings gets a GitHub token field, stored encrypted like the AI keys (write-only
  from the renderer). Without a saved token the cockpit uses `gh auth token` when the `gh` CLI is
  installed and logged in; without either it still works for public repositories (unauthenticated).
- Main process gets a provider-neutral CI service behind an adapter interface (one GitHub Actions
  adapter), new `ci:*` IPC channels and types in `src/shared/types/`.
- README: Source Control row in the views table and a *Builds* section (P-09).

No breaking changes: existing IPC types and settings only gain optional members.

## Scope

### In scope

- Read-only listing of workflow runs, jobs, steps, job graph, failed-job log tail, for the
  repository behind the workspace's `origin` remote, when that remote is on github.com.
- Polling only while runs are active; no polling while the view is not shown (badges load on view
  open/refresh).
- Badges in Branch Manager and Commit Log.
- Token setting (encrypted) and `gh auth token` fallback.
- Clear empty/error states: no GitHub remote, no workflows/runs, auth failure, rate limit,
  network unavailable.

### Out of scope

- Triggering, re-running, cancelling or approving workflows (P-02; possible later ticket).
- Pull requests and issues (rest of the planned SCM Browser).
- Other providers (GitLab, Azure DevOps, Bitbucket) — the adapter interface allows them, but only
  GitHub Actions is implemented.
- GitHub Enterprise Server hosts (non-github.com).
- Live log streaming, full log viewer, artifacts, timing/Gantt chart.
- A local build/task runner for `npm run …` scripts.
- Adding a CI workflow to this repository (can be a separate chore).
- Webhooks or push notifications.

## Acceptance Criteria

- **AC-1** — Given a workspace whose `origin` is a github.com repository with workflow runs, when
  the Builds view loads, then it lists the runs newest first with workflow name, branch, short
  commit SHA, status/conclusion and duration, and the "current branch" filter limits the list to
  runs of the checked-out branch.
- **AC-2** — Given a selected run whose workflow defines jobs with `needs:` dependencies, when its
  detail loads, then a Mermaid flowchart is rendered with one node per job, one edge per `needs`
  dependency, and a status class per node (queued, in_progress, success, failure, cancelled,
  skipped), and the header shows "n of m jobs finished".
- **AC-3** — Given a selected run, when a job is expanded, then its steps are listed in order with
  status and duration; and given a job that concluded `failure`, then the view shows the last
  lines (at most 200) of that job's log.
- **AC-4** — Given at least one listed run is queued or in progress, when the polling interval
  elapses, then the runs (and the selected run's jobs) are fetched again and the view updates; and
  given all listed runs are completed, or the view is unmounted, then no further requests are
  made, and requests never overlap.
- **AC-5** — Given runs exist for branches and commits, when Branch Manager and Git Overview's
  Commit Log are shown, then each branch row with a run shows the latest run's status badge and
  each commit with a run shows its status badge; rows without a run show no badge.
- **AC-6** — Given a token saved in Settings, when the cockpit calls the provider, then the
  request carries that token; given no saved token and `gh auth token` succeeds, then that token is
  used; given neither, then requests are unauthenticated. The renderer can set, clear and query the
  presence of the token but never read it, and no log line or IPC result contains it.
- **AC-7** — Given the provider cannot be used — origin is not a github.com repository, the token
  is rejected (401/403), the rate limit is exhausted, the network is unavailable, or the repository
  has no runs — when the Builds view loads, then every `ci:*` IPC call resolves (never rejects)
  with an `ok: false` code or an empty list, and the view shows a specific message for that case
  (keeping the last good data on a failed refresh).
- **AC-8** — Given the cockpit's own sources, when `npm test` runs, then the no-project-specifics
  test still passes (no repository names hard-coded), and an existing settings file without the
  new fields still loads unchanged.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none. IPC contract (`src/shared/types/ipc.ts`) gains an additive `ci` area; existing types unchanged |
| Data (tables, migrations) | none. New encrypted token entry next to the AI key store in `~/.developer-cockpit/`; settings gain only optional fields |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none. Renderer views Branch Manager and Commit Log gain badges (additive) |
| Knowledge base | README (views table, new *Builds* section, Settings token); `spec/03-features.md` §5 Pipelines notes it is implemented for GitHub Actions |

## Open Questions

- [resolved] Which CI providers in v1? → assumption: GitHub Actions only, behind a provider
  adapter interface modelled on the planned `SCMAdapter` pipeline methods; others are later tickets.
- [resolved] How is the GitHub token obtained? → assumption: encrypted token in Settings first,
  then `gh auth token` if available, else unauthenticated (public repos, 60 req/h). Reversible.
- [resolved] Read-only or with actions (re-run/cancel)? → assumption: read-only (P-02); actions
  need their own decision and confirmation UI.
- [resolved] Graph form? → assumption: Mermaid flowchart of jobs and `needs:` using the existing
  `MermaidDiagram` (zoom/full screen for free); no new graph dependency. Gantt timing deferred.
- [resolved] Where does the `needs:` graph come from? → assumption: from the workflow file at the
  run's head commit (fetched via the provider API), since the jobs API does not return
  dependencies; if it cannot be parsed, the graph shows jobs without edges.
- [resolved] Polling interval? → assumption: 10 s while active runs exist; nothing when idle.
- [resolved] Where does the view live? → assumption: a new *Builds* entry in the Source Control
  sidebar group, rather than a tab inside Git Overview.
