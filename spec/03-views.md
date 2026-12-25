# 03 · Views

What each view in the sidebar shows and does, in sidebar order. The views are declared in
`src/renderer/stores/navigation.ts` → `NAV_ITEMS`; their code is in
`src/renderer/views/<area>/`. Where a view reads the project, the relevant `cockpit.yaml` keys are
named; [04 · Data model](04-data-model.md) describes the file.

| Group | Views |
|---|---|
| Development | [Dashboard](#dashboard) · [Spec Tickets](#spec-tickets) · [Contracts](#contracts) · [API Explorer](#api-explorer) |
| Source Control | [Git Overview](#git-overview) · [Branch Manager](#branch-manager) · [Builds](#builds) |
| Knowledge | [Knowledge Base](#knowledge-base) · [Requirements](#requirements) · [Storyboards](#storyboards) · [File Explorer](#file-explorer) |
| Infrastructure | [Docker](#docker) · [Kubernetes](#kubernetes) · [Monitoring](#monitoring) |
| System | [AI Assistant](#ai-assistant) · [Settings](#settings) |

The status bar's [workspace selector](#workspace-selector) is described at the end.

## Dashboard

![Dashboard view](images/view-dashboard.svg)

The overview of all spec-driven work: your tickets, their progress and what needs you. Navigation
lives in the sidebar and Ctrl/Cmd+K; there are no quick-link cards. Clicking any ticket opens it in
Spec Tickets; a ticket created from the Dashboard opens there too.

### Data source

The spec workflow tickets in the workspace:

```
specs/
  changes/<PREFIX>-NNNN-<slug>/     active tickets
  archive/<PREFIX>-NNNN-<slug>/     finished tickets
    ticket.md                   front-matter: id, title, type, status, awaiting, autopilot,
                                modules, approvals, owner, created, blocked_from,
                                blocked_reason; body: ## Goal, ## Log
    proposal.md                 why/what; acceptance criteria **AC-n**
    design.md                   how; test strategy; policy compliance
    tasks.md                    - [x] **T-n** … (AC-n) tasks with verify: lines
    verification.md             evidence per AC; verdict
    evidence/last-run.json      written by `spec verify`
```

The cockpit does **not** parse these rules itself. It reads tickets through
the project's spec CLI (`specs.cli` in `cockpit.yaml`, by default `node specs/tools/spec.mjs`) with `list|status|gate … --json` and performs every action by running the same
CLI, so gates, approvals and evidence freshness are exactly what the CLI, CI and Claude Code see.
Only the four stage documents are read and written directly (see *Editing stage documents*);
`ticket.md` and `evidence/` are never written by the cockpit.

**Status** is the ticket's `status`: `proposal → design → plan → implement → verify → done`, or
`blocked` (with `blocked_from`). A ticket can additionally be *awaiting approval* of a stage
(`awaiting`), when that stage's gate passed but needs a human (`approvals` in `specs/config.json`, or
a policy exception in the design).

### Layout

Top to bottom:

| Element | Value |
|------|-------|
| KPI tiles | One row of six tiles over the active (non-archived) tickets: *Active tickets*, *In progress* (not done; blocked counts), *Awaiting approval*, *Blocked*, *Done*, and *Task completion* (ticked / all tasks as %, with a progress ring and "x of y tasks"; – when there are no tasks). Each tile has its own colour band and icon; values and labels stay in text colours. Every tile except *Task completion* filters the ticket table: *Active tickets* clears the stage filter, *In progress* and *Awaiting approval* apply the same cross-stage views as the table's stage select, and *Blocked* and *Done* filter to that stage; a tile click also switches the table to *All tickets*, and clicking the tile again removes the filter |
| Ticket progress | One full-width card: the donut and its legend on the left, **Your turn** on the right (stacked below `lg`), and the collapsible **Activity** bar along the bottom. **Donut**: a donut of the active tickets per stage in pipeline order proposal → design → plan → implement → verify → done, then blocked, with the total in the hole and a legend with stage, count and %. Hovering or focusing a segment shows "stage, n of total · p%" in the hole. Clicking a segment or legend entry (or Enter / Space on a focused segment) filters the ticket table to that stage and switches it to *All tickets*; clicking again, or *Clear* on the "Showing: stage" chip, removes the filter. The donut and the tiles count only active tickets; with *Show archived* on, the filtered table also lists archived tickets in that stage. The chart's text alternative lists the same numbers; "No active tickets yet." when empty, and "Tickets could not be loaded." after a failed load (the tiles then show –) |
| Signals | Part of the *Ticket progress* card. **Your turn**: tickets awaiting approval ("approve <stage>") and blocked tickets (with the reason), your own first; "Nothing needs you." when empty. **Activity**: a one-line bar, collapsed by default, showing "*n* new" and the latest entry (level, time, ticket id, text). Clicking it (or Enter / Space) expands the feed below it: the 20 most recent `## Log` entries of all active tickets, newest first, each with time, level, ticket id, title and event text, in a scroll box of fixed height. The expanded state lasts for the session, and the status-bar indicator opens the Dashboard with the feed expanded. "No activity yet." (nothing to expand) when there are no entries. Levels: *critical* (verify run failed, blocked, reopened, autopilot switched off), *attention* (gate passed, awaiting approval; changes requested), *good* (verify run passed, reached done), *info* (everything else, including unknown lines); each has a status icon and a visible label. Entries that arrived after the cockpit's first ticket load in this session carry a *new* pill. Every entry opens its ticket. After a failed load: "Signals are unavailable." and no Activity bar. |
| Tickets | The ticket table (below), with **New ticket**. While a ticket's verification is in progress, a line under its stage badge says where it is: "verify 2 of 6 · 3m12s / ~7m40s" (with "(+1)" when more commands run side by side), "verify step 4 of 5 · independent review · 6m05s" or "verify interrupted" |

**Stage colours** (`--stage-*` tokens in `globals.css`, separate light and dark steps): a categorical
palette, one hue per stage — proposal yellow, design aqua, plan orange, implement blue, verify
magenta, done violet — and the status-critical red, always with an alert icon, for blocked. The hue
order keeps every pair of neighbouring donut segments distinguishable under protan, deutan and
tritan colour vision; `test/renderer/stageColors.test.ts` checks this. Light yellow, aqua and
magenta are below 3:1 contrast, so they are only used next to their legend label.

**Ticket table**:

| Column | Source |
|--------|--------|
| ID | `id` |
| Title | `title`, with `type` and `modules` |
| Stage | `status` badge (archived / blocked highlighted; a withdrawn ticket shows `withdrawn`, with its reason as tooltip and in the detail), after a dot in the stage colour |
| Owner | `owner` |
| Tasks | ticked/total from `tasks.md`, with progress bar |
| Flags | awaiting approval, blocked (reason as tooltip), autopilot |

**Filters**: *My tickets* (default; `owner` equals `git config user.name`, case-insensitive; falls
back to all tickets when no git user is configured) / *All tickets*, stage (the six stages, blocked,
plus the tiles' cross-stage views *In progress* and *Awaiting approval*), module, free-text search
on id or title, and *Show archived*. Folders that cannot be loaded (missing or malformed
`ticket.md`) appear as error rows; the rest still load.

## Spec Tickets

![Spec Tickets view](images/view-spec-tickets.svg)

The workbench for driving one ticket through the workflow, across the whole content area; there is
no list pane.

**Header**: a **ticket switcher** (searchable by id or title over all loaded tickets; each option
shows id, title and stage; arrows, Enter, Escape; switching asks first when there are unsaved
document edits), **New ticket**, and **All tickets** (opens the Dashboard). With no ticket selected
the workspace shows the switcher and a pointer to the Dashboard. The last selected ticket is kept
when you come back and is re-read on open.

**Main column**: header (id, stage, type, owner, modules, approvals), stage progress across
the six stages (blocked shown in red), the feedback and its author while changes are requested, the Goal, the stage documents as tabs (rendered Markdown,
editable for the current stage, see below) and the ticket log. ` ```mermaid ` blocks in the
documents render as diagrams (see *Mermaid diagrams* under [Knowledge Base](#knowledge-base)).

**Stage badge** (here, in the ticket switcher and in the Dashboard table): the stage, or
*<stage> · awaiting approval* (amber) while a review is due, *<stage> · changes requested* (amber
outline, feedback as tooltip) until the stage is submitted again, and *blocked* (red) only for a
blocked ticket.

**Verify progress** (first card of the status rail, only while a verification is in progress or was
interrupted): the step ("Step 1 of 5 · commands", "Step 4 of 5 · independent review · 6m05s") with the
agent's note; every running command with its position ("2 of 6"), module, elapsed and expected time, and the
last 20 lines of its log; the run's commands still *queued* and those *finished* with exit code and
time. Elapsed times count up on screen, and the log is read every 2 s while the card is open; neither
runs the spec CLI. An interrupted run (its process is gone) names the command, or the policy
check, it stopped at.

**Status rail** (right; below the main column on narrow windows): the current **gate result**
(PASS/FAIL, errors, warnings, policy exceptions, or the draft result while editing) with the next
step and the workflow actions, the task list and AC coverage, and the **verification evidence**
(result, time, *Fresh* or *Stale* as the gate judges it, missing modules).

### Editing stage documents

The document of the ticket's **current stage** can be edited in place: proposal → `proposal.md`,
design → `design.md`, plan and implement → `tasks.md`, verify → `verification.md` (a blocked ticket
uses the stage it was blocked from). Its tab shows **Edit <file>**; the other documents stay
read-only with a hint, because changing a stage that already passed its gate or approval is what
**Reopen** is for. Archived and done tickets have nothing editable. If the stage changes while a
document is open (e.g. `spec advance` in a terminal), the editor closes, asking first when there are
unsaved edits.

- **Editor**: Monaco in Markdown mode, *Modified* badge, **Save** (or Ctrl/Cmd+S), **Done**. Monaco
  is loaded from the app bundle (`src/renderer/lib/monaco.ts`), never from a CDN, which the renderer
  CSP would block; the same applies to the Contracts → Editor tab.
- **Live gate check**: 500 ms after typing stops, the current stage's gate runs on the unsaved text
  (`spec gate <id> <stage> --draft <file> --json`, text on stdin, nothing written). The gate panel
  shows that result labelled *draft (unsaved)*; after saving it shows the saved file's result again.
- **Tick tasks**: at the implement stage each task has a checkbox; toggling it changes only that
  task's `[ ]`/`[x]` marker in `tasks.md`. Checkboxes wait while `tasks.md` has unsaved edits. If
  `tasks.md` changed on disk meanwhile, the tick is not applied; the list reloads and you tick again
  (a tick has no text of its own, so there is no Overwrite).
- **Conflicts**: every save and tick sends the text the editor loaded. If the file on disk differs
  (CLI, Claude Code, another editor), nothing is written and a banner offers **Reload from disk**
  (drop the edits) or **Overwrite**. An editor without unsaved edits follows changes on disk.
- **Unsaved edits**: switching ticket, document tab or view asks for confirmation first; **Advance**,
  **Approve** and **Request changes** are disabled until the edits are saved or discarded, because
  they act on the saved files. (Closing the window is not guarded yet.)

The main process enforces the same rules: it accepts only the four document names (never paths),
only the current stage's document, at most 1 MB, and ticks only at the implement stage.

### Workflow actions

Each action runs one CLI command and shows its output and exit code (0 ok, 1 rejected with the
CLI's errors, 3 awaiting approval). Buttons are disabled while an action runs; archived tickets are
read-only.

| Action | CLI |
|--------|-----|
| New ticket (title, type, modules, goal) | `new "<title>" --type --modules --goal` |
| Advance | `advance <id>` |
| Approve… (only when awaiting; explicit confirmation) | `approve <id> <awaiting> --by <git user.name>` |
| Request changes… (only when awaiting; feedback required, line breaks are joined) | `request-changes <id> "<feedback>" --by <git user.name>` |
| Reopen… (earlier stage + reason) | `reopen <id> <stage> "<reason>"` |
| Block… (reason) / Unblock | `block <id> "<reason>"` / `unblock <id>` |
| Withdraw… (reason required; not for done tickets) | `withdraw <id> "<reason>"`: the ticket is archived as withdrawn |
| Archive… (only when done; explicit confirmation) | `archive <id>`: the folder moves to `specs/archive` and its verify logs are deleted |
| Note… | `note <id> "<text>"` |
| Autopilot on/off | `autopilot <id> on` / `off` |

Approving and requesting changes are human actions. The cockpit refuses them when the ticket is not awaiting approval or
no git user is configured. Actions, document saves and ticks are reachable only from the cockpit
UI (renderer IPC), never through events or from AI features.

After **Archive…** or **Withdraw…** the ticket stays open, read-only, and *Show archived* is switched on.

`spec verify` stays in the terminal for now; its results show up in the detail panel.

### Live updates and signals

The file watcher on `specs/changes/**` and `specs/archive/**` emits one coalesced
`specs:tickets-changed` event per burst of changes. The list, the open detail and the Dashboard
re-read, so changes made by the CLI or Claude Code appear within about a second. The subscription is
app-wide (`SignalsWatcher` in `App`), so tickets stay current in every view. The watcher holds no
handle inside the ticket folders, so `spec archive` and `spec withdraw` can move them on Windows while
the cockpit is open. Verify logs do not trigger a re-read. While a verification runs, the tickets
are also re-read every 30 s, because a killed run changes no file.

**Signals in every view.** The list carries each ticket's last 20 `## Log` entries (`recentLog`,
read from `ticket.md` by the main process). Each reload is compared with what the session has
already seen:

- A new *critical* or *attention* entry raises a toast (bottom right, 8 s, at most 3) with the ticket
  id, event text and **Open**.
- It also counts in the status bar: a bell, the number of unseen signals and the latest one's text.
  A click opens the Dashboard and resets the count.
- *Good* and *info* entries only appear in the Activity feed.
- Entries present at the first load never count as new. The seen state lasts for the session only.

## Contracts

The project's API contracts: the OpenAPI (`.yml`, `.yaml`) and Avro (`.avsc`) files in the
folders `cockpit.yaml` → `specs.openApiPaths` and `specs.avroPaths` name (or Settings → Specs when
the file does not). Three tabs:

| Tab | Content |
|---|---|
| Editor | The contract files, in Monaco with syntax validation and **Save** (Ctrl/Cmd+S). Saving is allowed only inside the configured folders (a sibling such as `openapi-old/` does not count) and only for those extensions. |
| Domain Model | Records, enums and commands parsed from both kinds of file, with their fields and references. |
| Code Generation | The project's generators from `cockpit.yaml` → `codegen`, one card each, plus **Run all** (top to bottom). Output and exit status are shown. |

A `codegen` entry is `{ id, name, description, cwd, command, windowsCommand?, inputs? }`.
`command` is an argument list run in `cwd` (which must stay inside the workspace) without a shell,
with a 10-minute timeout; on Windows `windowsCommand` is used when given, and `.bat`/`.cmd` files go
through `cmd.exe` (write them as `.\\gradlew.bat`). A task id that is not in the file never starts a
process. Services: `SpecsService`, `CodeGenService`.

## API Explorer

Lists the operations of each spec under `apiExplorer.apis`. Picking one fills the request editor:
path and query parameters, and a body built from the request schema. A polymorphic body (OpenAPI
`discriminator` or `oneOf`) offers one variant per concrete schema. The body is checked against the
schema as you type. `.http` files under `templateSources` are listed as templates; their
headers fill the editor, and their `@variables`, request variables such as
`{{token.response.body.access_token}}` (from the last response of the template `# @name token`)
and `{{$guid}}`, `{{$timestamp}}`, `{{$datetime iso8601}}` and `{{$randomInt a b}}` are resolved
when you send. Requests other than GET, HEAD and OPTIONS to a host that is not local
ask for confirmation first, and redirects are shown rather than followed. Sent requests are kept in
a history of 100; the values of credential headers (`Authorization`, `Cookie`, API keys, tokens)
are not stored.

| Tab | Content |
|---|---|
| Operations | The operations of every API in `apiExplorer.apis`, grouped by API, and the request editor (method, URL, parameters, headers, body) with the last response (status, duration, body). |
| Templates | The `.http` templates from `apiExplorer.templateSources` (and Settings → Infrastructure → *API Explorer template files*), and **Save as template**, which appends a named request to a listed file and never rewrites existing text. |
| History | The last 100 requests, newest first, with **Restore** and **Clear history**. |

Requests are sent by the main process (`HttpRequestService`), so no CORS or CSP applies, and the
`baseUrl` of each API is the only prefix used. The `.http` format is described in
[04 · Data model](04-data-model.md#api-explorer-files).

## Git Overview

The workspace repository through simple-git: the current branch with ahead/behind counts, a **Commits**
tab (the log, with a CI state dot per commit, see [Builds](#builds)) and a **Changed Files** tab
(staged, unstaged, untracked and conflicted files) with the unified diff of the selected file, or the reason why there is none. It refreshes when
files in the watched folders change and on **Refresh**. It does not stage, commit or push.

## Branch Manager

Local and remote branches with their last commit, the current one highlighted and a CI state dot
for each (see [Builds](#builds)). Actions on a local branch: **Checkout**, and **Delete** after a
confirmation; a new branch can be created from the current one. These are the only Git writes in
the cockpit.

## Builds

The Builds view (Source Control) is a read-only look at the GitHub Actions runs of the workspace's
repository. The repository comes from the `origin` remote; when that is not a github.com
repository the view says so. Other CI providers and GitHub Enterprise hosts are not supported yet.

It shows:
- the latest 50 workflow runs, newest first: state, workflow, title, branch, commit, event,
  duration, start. **All branches** or **Current branch** (the checked-out one);
- for a selected run, the **job graph**: one node per job, coloured by state, with an arrow from
  each job to the jobs that `needs:` it (read from the workflow file at the run's commit), zoomable
  and full screen like other diagrams, plus "n of m jobs finished";
- each job's steps with state and duration, and for a failed job the last 200 lines of its log.

While a listed run (or the selected run's job) is queued or running, the view refreshes every 10 s
(every 60 s without a token, see below). When everything has finished it stops asking until you
press Refresh or open the view again. After GitHub reports its rate limit is used up, it waits for a
manual Refresh.

Branch Manager rows and Git Overview's commit log show a dot with the state of the latest run for
that branch or commit, taken from the same latest 50 runs (fetched once and reused for 30 s).

**Token.** The cockpit uses, in this order: a token saved in Settings → Source Control → CI token
(encrypted with your OS account like the AI keys, in `ci-token.json` next to `config.json`, never
shown again); otherwise the `gh` CLI's login (`gh auth token`), if `gh` is installed; otherwise no
token. With a token, unchanged answers (ETag, 304) do not count against GitHub's rate limit.
Without a token only public repositories work, GitHub allows 60 requests per hour and counts every
one, so the view polls once a minute; job logs need a token. A fine-grained token with read access
to Actions and Contents is enough. A workflow file is read once per commit for the job graph.

Not included yet: re-running, cancelling or starting workflows, pull requests and issues, live log
following, artifacts, a timing chart, other providers.

## Knowledge Base

![Knowledge Base view](images/view-knowledge-base.svg)

Browse, search, check and chat with the project's Markdown knowledge base: `cockpit.yaml` →
`knowledgeBase.root` (default `knowledge-base`) and any `additionalRoots`. Three panes:

- **Left**: search (Fuse.js over titles, front matter and text, every root) and the tree.
- **Centre**: **Document**, **Chat** or **Health**, one at a time, so each gets the full width.
- **Right**: the open document's table of contents.

### Tree

A **Folders / Types** toggle above the tree switches how it browses:

- **Folders** (the default) is the folder tree, nested to any depth. With additional roots it shows
  one collapsible section per knowledge base: the main one first, then each additional root, named
  after its last path segment. A root whose folder is missing is listed as unavailable.
- **Types** groups documents by their front-matter `type`. Structured types come first
  (Capability, Requirement, Use Case, Actor, Domain Concept, …), other types by name, and
  untyped documents last.
  - Capabilities are split by `maturity` (implemented, partial, planned).
  - Requirements are split Functional / Non-functional, in `id` order, with the id leading the
    label.
  - Each type shows its count and collapses. Deprecated documents are struck through, as in
    the folder view.
- Navigation files (`index.md`, `log.md`) are left out of both, and the choice is kept while the
  app runs.

### Document

Rendered Markdown (GitHub-flavoured) with syntax-highlighted code, heading anchors, the table of
contents, and a front-matter panel (type, status, dates, tags, sources). A link to an `http` or `https`
address opens in the browser, here and in every other document and diagram. Relative and `#section`
links do nothing yet, and other addresses are refused.

**Mermaid diagrams** (here and in spec ticket documents, one shared renderer): a ` ```mermaid `
block renders as an SVG diagram in the cockpit theme, re-rendered when the theme changes. While it
loads the source is shown; invalid syntax shows the error and the source, and the rest of the
document renders normally. **Copy diagram source** copies the block's text, and a diagram can be
zoomed (wheel or buttons), panned and opened full screen. Linked nodes
open in the browser, also full screen; a drag that starts on one pans. Mermaid runs with
`securityLevel: 'strict'` and is loaded on first use, so it does not slow app startup.

### Chat

The KB chat answers from the knowledge base. With `knowledgeBase.serverUrl` (or the AI settings'
knowledge server URL, which wins) it uses an MCP server over streamable HTTP that offers the tools
`searchKnowledgeBase(query)`, `readKnowledgeBase(path, anchor?, offset?, limit?)` and
`getKnowledgeBaseOverview()`; paths are given as `<knowledge base root>/<path>`. Without a server,
or while it is unreachable, the chat uses the cockpit's own search and read tools.

The chat needs an AI provider (see [05 · AI](05-ai.md)). Its citations open the cited document in
the view.

### Additional roots

`knowledgeBase.additionalRoots` lists more Markdown folders, for example a generated code wiki:
`additionalRoots: [openwiki]`.
- Each gets its own section in the Folders tree (see *Tree* above). The type view, search and the
  chat's local tools cover every root.
- Its documents are addressed as `<name>/<path>` (`openwiki/quickstart.md`), so serve it from the
  knowledge server as a repository of that same name. KB chat citations then open in the view.
- The KB health checker, requirements and storyboards stay on `root`.

### Health

The **Health** panel runs the project's checker (`knowledgeBase.checkScript`,
`<script> <root> --repo <workspace> --json`) on the main knowledge base and shows its findings.
- **Scope**: pick a knowledge base as a whole (`<name> (all)`) or one of its folders (subfolders
  included; `root` is the knowledge base's own files). Documents, By type, By status and By folder
  count the documents in the scope (front matter `type` and `status`; index.md and log.md not
  counted), for every knowledge base, additional roots included. Errors, warnings and their counts
  are limited to the scope. If a re-check finds the selected folder gone, the scope goes back to its
  knowledge base.
- The checker's requirement and review-age statistics cover the whole main knowledge base, so they
  show only when it is selected as a whole.
- Additional roots are not checked: their scope shows statistics only.
- Findings are grouped by rule, errors first. A group with more than 10 findings starts collapsed;
  click its rule to show them.
- **Rule help**: a checker may add a `rules` object to its JSON report, and the panel then shows
  each rule's text under its group:
  `"rules": { "<RULE>": { "description": "what it checks", "fix": "how to clear a finding" } }`.
  Both fields are optional.

## Requirements

The project's capability catalogue, read from fixed folders of the main knowledge base
(`src/main/services/kbLayout.ts`):

| Tab | Folder | Shows |
|---|---|---|
| Capabilities | `capabilities/` | Each capability with its maturity, status, commands, use cases and requirements. |
| Use Cases | `capabilities/use-cases/` | Actors, capability, preconditions, postconditions, main and alternative flows, linked requirements. |
| Functional Requirements | `capabilities/functional-requirements/` | Id, title, priority (must/should/could/won't), status, implementation, capability. Each lists the storyboards whose steps link to it. |
| Non-Functional Requirements | `capabilities/non-functional-requirements/` | Category, metric, target, implementation, capability. |
| Actors | `capabilities/actors/` | Name, kind (human, system, external), responsibilities. |

A knowledge base without these folders shows empty tabs. The front-matter fields are listed in
[04 · Data model](04-data-model.md#requirements).

## Storyboards

End-to-end process journeys as files: an ordered sequence of steps between lanes (actors, systems,
external parties), each with prose, optional Excalidraw sketches, data in and out, alternate paths
and links to the contracts, requirements and the knowledge base. The view has a catalogue on the
left and the selected journey on the right, with three overview modes (Strip, Lanes, Sequence),
keyboard navigation, a presentation mode, editing with a wizard and a step editor, evidence and
drift badges, and exports to Mermaid, HTML and PDF.

The roots come from `cockpit.yaml` → `storyboards.roots` (default `<knowledge base>/storyboards`).
The full description is [06 · Storyboards](06-storyboards.md).

## File Explorer

The workspace's file tree (`FsService`), and a read-only Monaco preview of the selected file, with
syntax highlighting chosen by file extension. A path outside the workspace is refused,
also when a symbolic link leads there, and the tree or the preview says so. Links that stay inside work.

## Docker

The Docker view lists the local containers (`docker ps -a`, `docker stats`) and their logs. It is
read-only. For each container it also shows whether the image is stale:

- **Build age:** "built 2 d ago" under the image name, with the exact UTC time on hover.
- **newer image:** the container's tag now resolves to a newer image than the one it runs. Recreate
  the container.
- **source changed:** for a service docker compose builds, its `build.context` has a commit, or a
  modified uncommitted file, newer than the image. The hover text names the commit. Rebuild the
  image.
- A summary line counts the containers running an outdated image.

Everything comes from Docker (`inspect`, `image inspect`, the `com.docker.compose.*` labels,
`docker compose config`) and `git` in the build context, so it works for any compose project. The
git and compose lookups run at most once a minute per project.

Not checked:
- services only in a non-default compose profile, or whose compose file needs environment variables
  the cockpit was not started with (`docker compose config` runs with the cockpit's environment);
- files a Dockerfile takes from outside its build context;
- services that run an image another service builds;
- newer tags or digests in remote registries.

Docker can be turned off, and its refresh interval (default 5 s) and CLI path set, in Settings →
Infrastructure.

## Kubernetes

The Kubernetes view is a read-only look at a local cluster through `kubectl` (on PATH, or
`infrastructure.kubectlPath`). Turn it on in Settings → Infrastructure. It uses the kubeconfig
context `docker-desktop` (Docker Desktop's cluster) unless you pick another one, for example a
`k3d-…` cluster. The choice is saved in your personal settings.

It shows:
- the server version and ready nodes;
- a namespace filter;
- **Pods**: status as kubectl shows it, ready, restarts, age, node. Unhealthy pods and restarts are
  highlighted. Click a pod for its last 200 log lines.
- **Deployments** and **Services**.

It refreshes every 5 s while open, and every kubectl call has a 10 s request timeout.

Not included yet: actions (delete, scale, restart, apply, port-forward, exec), live log following,
events, resource usage, and other resource kinds.

## Monitoring

Each entry under `monitoring.services` becomes a tile, grouped by `group`:

| `check.kind` | UP when |
|---|---|
| `http` | `GET url` answers with a status below 400 |
| `spring-actuator` | `GET url` (an actuator health endpoint) reports `status: UP`; components are listed |
| `tcp` | `host:port` accepts a connection |

A tile shows the status, why a service is down, its response-time sparkline and a strip of the
last 30 checks. The header counts the services that are up, and a timeline lists every status
change. History is kept in memory for the session (it survives switching views, not a restart); use
Grafana for long-term history.

Panels show metrics as a single value (`stat`), a line over time (`timeseries`) or one bar per
label value (`bars`), in the units `count`, `ms`, `s`, `percent`, `bytes` or `perMinute`. A panel
reads either:

- `source: { kind: promql, query }` from `monitoring.prometheusUrl` (Prometheus, Mimir or any
  compatible API); a timeseries panel covers the last 15 minutes; or
- `source: { kind: scrape, service, metric, labels?, by?, quantile?, rate? }` from a service's
  `metricsUrl` (Prometheus text format), fetched once per poll. `quantile` reads a histogram's
  `_bucket` series; `rate` turns a counter into a per-minute rate.

A panel whose source fails shows its error; the others are unaffected. All requests are made by the
main process, only to the URLs in the file.

## AI Assistant

A chat with an agent that can call tools: the knowledge-base search, and the tools of the MCP
servers listed in `ai.mcpServers` in the personal `config.json`. A run is a bounded loop (at most 20 steps, 5 by default) whose
messages, tool calls and tool results stream into the view; **Stop** ends it. Without a configured
provider the prompt says so and nothing is sent. See [05 · AI](05-ai.md).

## Settings

Personal settings, saved to `~/.developer-cockpit/config.json`. Settings that the project's
`cockpit.yaml` states are shown read-only with a note, because the file wins. Above the
tabs, the **Project file** card shows whether `cockpit.yaml` was found, what it states, and its
problems.

| Tab | Settings |
|---|---|
| General | Workspace root (applies at the next start; use the workspace selector to switch now), theme (Light, Dark, Matador, Jurassic, Abyss, Sandstone, each with samples of its colours, or System; applies when saved, also to editors and diagrams), font size of the editors (10–24 px, default 14; applies to open editors when saved). |
| SCM | Default branch. The **CI token** for the Builds view. |
| AI | Provider (Anthropic, OpenAI, local OpenAI-compatible), model, base URL (local), knowledge server MCP URL, max tokens, temperature; **API keys** per provider, encrypted with the OS account; usage totals. |
| Knowledge Base | Root path; **Storyboards**: roots, writable, size limits. |
| Infrastructure | Docker on/off, refresh interval and CLI path; Kubernetes on/off; API Explorer template files. |
| Specs | OpenAPI and Avro paths for the Contracts view. |

## Workspace selector

The workspace is, in this order: `COCKPIT_WORKSPACE_ROOT` when set (for one run); the workspace
root saved in Settings or by the selector; otherwise the Git repository the cockpit's own code sits
in (in a development checkout, the cockpit's repository).

The project name at the right of the status bar opens a list of
repositories:
- the current workspace;
- the saved ones (`general.workspaces` in your settings);
- the folders next to it that contain a `cockpit.yaml`.

Each is shown with its project name and its GitHub `owner/name` (from the `origin` remote).
Picking one asks for confirmation, saves it and moves the running cockpit to it without a restart:
the knowledge base, files, Git, requirements, spec tickets, storyboards, file watching and the Help
menu follow the new workspace, then the window reloads (in development `npm run dev` keeps running).
Open documents and selections reset with the reload. Picking the current workspace does nothing. A
saved folder that no longer exists is listed as unavailable. While `COCKPIT_WORKSPACE_ROOT` is set,
the workspace cannot be switched. Changing the workspace root in Settings applies at the next start.
