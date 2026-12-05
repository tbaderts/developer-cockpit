# Developer Cockpit

A desktop workbench for spec-driven development, with lightweight infrastructure management. One
window for a project's spec tickets, knowledge base, contracts, storyboards, Git, Docker, service
monitoring and an AI assistant.

The cockpit knows nothing about any particular project. What it shows — where the knowledge base
lives, which contracts and APIs exist, which code generators to run, which services to monitor —
comes from a `cockpit.yaml` file in the project's repository.

## Views

| Group | View | What it does |
|---|---|---|
| Development | Dashboard | Spec ticket KPIs and signals |
| | Spec Tickets | The spec workflow (proposal → design → plan → implement → verify) through the project's spec CLI |
| | Contracts | Edit OpenAPI and Avro files, browse the model, run the project's code generators |
| | API Explorer | The operations of the project's OpenAPI specs, `.http` templates, request history |
| Source Control | Git Overview, Branch Manager, Builds | Status, diffs, log, branches; GitHub Actions runs with a job graph and CI badges on branches and commits (see below) |
| Knowledge | Knowledge Base | Browse, search and chat with the project's Markdown knowledge base; health checks |
| | Requirements | Capabilities, use cases, functional and non-functional requirements, actors |
| | Storyboards | End-to-end journeys with sketches, prose and evidence |
| | File Explorer | The workspace's files |
| Infrastructure | Docker | Containers, stats and logs from the local Docker daemon; image build age and outdated images (see below) |
| | Kubernetes | Read-only view of a local cluster (`docker-desktop` by default): pods, deployments, services, pod logs (see below) |
| | Monitoring | The project's services and metric panels (see below) |
| System | AI Assistant, Settings | An agent with MCP tools; personal settings, AI keys and the CI token |

## Getting started

Requirements: Node.js 22 or later, Git, and Docker if you want the Docker view.

```bash
npm install
npm run dev        # Vite + Electron with hot reload
npm run build      # production build into dist/
npm run package    # installers via electron-builder
npm test           # unit and component tests (Vitest)
npm run typecheck
```

The cockpit opens the Git repository it is started from. To point it at another project, use the
workspace selector in the status bar, set the workspace root in Settings, or start it with
`COCKPIT_WORKSPACE_ROOT=/path/to/project`.

**Workspace selector.** The project name at the right of the status bar opens a list of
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

## The project file: `cockpit.yaml`

Put a `cockpit.yaml` at the root of the project's repository and commit it. Every section is
optional; without the file the cockpit starts with empty defaults and tells you where to add it.
[`examples/cockpit.yaml`](examples/cockpit.yaml) is a complete, commented example.

| Section | Used by | Keys |
|---|---|---|
| `project` | Titles, AI prompts | `name`, `description` |
| `knowledgeBase` | Knowledge Base, Requirements, KB chat | `root` (default `knowledge-base`), `additionalRoots` (more Markdown folders, below), `checkScript` (KB health checker), `stateDiagramDoc` (storyboard links to state transitions), `serverUrl` (knowledge server, below) |
| `specs` | Spec Tickets, Contracts | `cli` (default `specs/tools/spec.mjs`), `openApiPaths`, `avroPaths` |
| `codegen` | Contracts → code generation | list of `{ id, name, description, cwd, command, windowsCommand?, inputs? }`; `command` is an argument list, run in `cwd` without a shell |
| `watch` | Live refresh | extra folders to watch |
| `links` | Help menu, Monitoring header | list of `{ label, url }` |
| `storyboards` | Storyboards | `roots` (default `<knowledge base>/storyboards`), `library` (Excalidraw library file in `_library`) |
| `apiExplorer` | API Explorer | `templateSources` (`.http` files), `apis` (list of `{ name, spec, baseUrl }`) |
| `monitoring` | Monitoring | `intervalSeconds`, `prometheusUrl`, `services`, `panels` |

The file is validated when it is read and re-read when it changes. An invalid entry is reported
with its path (for example `monitoring.services[2].check.url: Must be an http(s) URL`) in Settings →
Project file and in the Monitoring view; the rest of the app keeps working with the defaults.

**Trust.** `cockpit.yaml` decides what the cockpit runs and calls: the code-generation commands,
the spec CLI and KB checker scripts, and the hosts it monitors and sends requests to. Opening a
repository with the cockpit is like running its build: only open repositories you trust.

Personal settings — theme, AI provider and keys, the workspace root — stay in
`~/.developer-cockpit/config.json` (override the folder with `COCKPIT_CONFIG_DIR`). Settings that
`cockpit.yaml` states are shown read-only there.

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

## API Explorer

Lists the operations of each spec under `apiExplorer.apis`. Picking one fills the request editor:
path and query parameters, and a body built from the request schema. A polymorphic body (OpenAPI
`discriminator` or `oneOf`) offers one variant per concrete schema. The body is checked against the
schema as you type. `.http` files under `templateSources` are listed as templates; their
`@variables` and `{{$guid}}`, `{{$timestamp}}`, `{{$datetime iso8601}}` and `{{$randomInt a b}}`
are resolved when you send. Requests other than GET, HEAD and OPTIONS to a host that is not local
ask for confirmation first, and redirects are shown rather than followed. Sent requests are kept in
a history of 100; the values of credential headers (`Authorization`, `Cookie`, API keys, tokens)
are not stored.

## Knowledge server

The KB chat answers from the knowledge base. With `knowledgeBase.serverUrl` (or the AI settings'
knowledge server URL, which wins) it uses an MCP server over streamable HTTP that offers the tools
`searchKnowledgeBase(query)`, `readKnowledgeBase(path, anchor?, offset?, limit?)` and
`getKnowledgeBaseOverview()`; paths are given as `<knowledge base root>/<path>`. Without a server,
or while it is unreachable, the chat uses the cockpit's own search and read tools.

`knowledgeBase.additionalRoots` lists more Markdown folders, for example a generated code wiki:
`additionalRoots: [openwiki]`.
- The Knowledge Base view's Folders tree shows one collapsible section per knowledge base, as
  kb-explorer does: the main knowledge base first, then each additional root, each named after its
  last path segment and showing its own folders. A root whose folder is missing is listed as unavailable. With no
  additional roots, the tree is the plain folder tree. The type view, search and the chat's local
  tools cover every root.
- Its documents are addressed as `<name>/<path>` (`openwiki/quickstart.md`), so serve it from the
  knowledge server as a repository of that same name. KB chat citations then open in the view.
- The KB health checker, requirements and storyboards stay on `root`.

### Knowledge base health

The Knowledge Base view's **Health** panel runs the project's checker (`knowledgeBase.checkScript`,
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

## Spec workflow

The Spec Tickets view drives the project's own spec CLI (`specs.cli`); the cockpit only calls it
and shows the result, so the workflow rules live with the project. Approvals are recorded by the
CLI under the Git user.

Ticket ids carry the repository's prefix from its `specs/config.json` → `idPrefix` (`SPEC-0001`,
`DC-0001`, …), and the view accepts any of them. This repository has its own tickets (`DC-nnnn`)
in [specs/](specs/). Its policies are in `specs/policies/architecture-policies.md`, and
`specs/project.md` is the guide for agents. The workflow engine is installed from the oms
repository: `node ../oms/specs/tools/spec.mjs install . --check` reports whether it is current.
Cockpit tickets before SPEC-0086 are in the oms archive.

## Other environment variables

| Variable | Effect |
|---|---|
| `COCKPIT_WORKSPACE_ROOT` | Workspace for this run only |
| `COCKPIT_CONFIG_DIR` | Folder of the personal `config.json` |
| `COCKPIT_STORYBOARDS_ROOTS`, `_ENABLED`, `_WRITABLE`, `_MAX_SOURCE_BYTES`, `_MAX_ASSET_BYTES` | Storyboard overrides |
| `COCKPIT_WS_PORT` | Port of the internal event WebSocket |
| `COCKPIT_DEVTOOLS` | Open the developer tools |

## Design documents

[`spec/`](spec/README.md) holds the blueprint the cockpit was built from. It was written while the
cockpit was developed inside an order management system, and its examples still refer to it.
