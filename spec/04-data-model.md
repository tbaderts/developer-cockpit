# 04 · Data model

The cockpit has no database. Everything it shows comes from files: the project's files in the
workspace, which are committed and reviewed in Git, and the user's own files in
`~/.developer-cockpit/`. Session state (selections, monitoring history, unseen signals) lives in
memory and is gone after a restart.

## Where things live

| Data | File | Written by the cockpit? |
|---|---|---|
| Project configuration | `<workspace>/cockpit.yaml` | No |
| Spec tickets | `<workspace>/specs/changes/`, `specs/archive/` | Only the current stage document and task ticks; everything else through the spec CLI |
| Knowledge base | `<workspace>/<knowledgeBase.root>/`, `additionalRoots` | No |
| Requirements | `<knowledge base>/capabilities/…` | No |
| Storyboards | `<storyboards.roots>/<story>/` | Yes, from the editor (see [06 · Storyboards](06-storyboards.md)) |
| Contracts | `specs.openApiPaths`, `specs.avroPaths` | Yes, from the Contracts editor |
| API templates | `.http` files in `apiExplorer.templateSources` | Appends only (**Save as template**) |
| Personal settings | `~/.developer-cockpit/config.json` | Yes |
| AI provider keys | `~/.developer-cockpit/ai-keys.json` | Yes, encrypted with the OS account (Electron `safeStorage`) |
| CI token | `~/.developer-cockpit/ci-token.json` | Yes, encrypted the same way |
| API Explorer history | `~/.developer-cockpit/api-explorer-history.json` | Yes |
| AI usage | `~/.developer-cockpit/ai-usage.json` | Yes, one entry per run |

`COCKPIT_CONFIG_DIR` moves the whole `~/.developer-cockpit/` folder. The keys, the history and the
usage log are written through a temporary file and a rename, so a crash never leaves half a file.

## `cockpit.yaml`

The project file, at the workspace root. Every key is optional; without the file the cockpit starts
with the defaults below and Settings says where to add it. The schema is
`projectConfigSchema` in `src/shared/projectConfig.ts` (zod); [`examples/cockpit.yaml`](../examples/cockpit.yaml)
is a complete, commented example.

| Key | Default | Meaning |
|---|---|---|
| `project.name`, `project.description` | `Project`, empty | Shown in titles and the workspace selector; given to AI prompts. |
| `knowledgeBase.root` | `knowledge-base` | The Markdown knowledge base. |
| `knowledgeBase.additionalRoots` | `[]` | More Markdown folders, each its own section in the tree. |
| `knowledgeBase.checkScript` | `tools/okf-check/okf-check.mjs` | The checker the Health panel runs. |
| `knowledgeBase.stateDiagramDoc` | none | A document whose `stateDiagram` transitions storyboard steps may link to. |
| `knowledgeBase.serverUrl` | none | MCP endpoint of a knowledge server for the KB chat. |
| `specs.cli` | `specs/tools/spec.mjs` | The spec workflow CLI. |
| `specs.openApiPaths`, `specs.avroPaths` | `[]` | Contract folders (Contracts, storyboard links). |
| `codegen` | `[]` | Code generators: `{ id, name, description, cwd, command, windowsCommand?, inputs? }`. |
| `watch` | `[]` | Extra folders whose changes refresh the cockpit. |
| `links` | `[]` | `{ label, url }` entries for the Help menu and the Monitoring header. |
| `storyboards.roots` | `<knowledge base>/storyboards` | Storyboard folders; `*` matches one folder level. |
| `storyboards.library` | `storyboard.excalidrawlib` | The Excalidraw library file in a root's `_library/`. |
| `apiExplorer.templateSources` | `[]` | `.http` template files. |
| `apiExplorer.apis` | `[]` | `{ name, spec, baseUrl }`: the OpenAPI specs the API Explorer lists. |
| `monitoring.intervalSeconds` | `10` | Poll interval, 5–300 s. |
| `monitoring.prometheusUrl` | none | Any Prometheus-compatible HTTP API; required by `promql` panels. |
| `monitoring.services` | `[]` | `{ name, group?, check, metricsUrl?, links? }`; `check` is `http` or `spring-actuator` with `url`, or `tcp` with `host` and `port`, each with an optional `timeoutMs` (100–30 000, default 3000). Names must be unique. |
| `monitoring.panels` | `[]` | `{ title, type: stat \| timeseries \| bars, unit?, source, by? }`; `source` is `{ kind: promql, query }` or `{ kind: scrape, service, metric, labels?, by?, quantile?, rate? }`. A scrape panel needs a service with a `metricsUrl`. |

**Validation.** `ProjectConfigService` reads the file when it is first needed and again whenever
its modification time or size changes. An invalid entry is reported with its path (for example
`monitoring.services[2].check.url: Must be an http(s) URL`) in Settings → Project file and in the
Monitoring view. Until it is fixed the cockpit uses the defaults for the whole file and keeps
working. Adding a key to the schema is a compatible change only if it has a default (policy P-06).

**Trust.** The file decides what the cockpit runs and calls: the code-generation commands, the spec
CLI and the checker script, and the hosts it monitors and sends requests to. Opening a repository
in the cockpit is like running its build: only open repositories you trust.

## Personal settings: `config.json`

The shape is `CockpitConfig` in `src/shared/types/config.ts`; `ConfigService` fills every missing
key from `DEFAULT_CONFIG`, so older files keep loading.

`general.theme` is `light`, `dark`, `matador`, `jurassic`, `abyss`, `sandstone` or `system`; any other value
shows the dark theme.

```json
{
  "general": {
    "workspaceRoot": "",
    "workspaces": ["C:\\work\\acme-shop"],
    "theme": "dark",
    "fontSize": 14,
    "sidebarCollapsed": false
  },
  "scm": { "defaultBranch": "main" },
  "ai": {
    "provider": "anthropic",
    "model": "claude-sonnet-4-6",
    "apiKeyEnvVar": "ANTHROPIC_API_KEY",
    "maxTokens": 4096,
    "temperature": 0.7,
    "mcpServers": [],
    "knowledgeServerUrl": ""
  },
  "knowledgeBase": {
    "rootPath": "knowledge-base"
  },
  "infrastructure": {
    "dockerEnabled": true,
    "dockerRefreshIntervalSeconds": 5,
    "kubernetesEnabled": false,
    "apiTemplateSources": []
  },
  "specs": { "openApiPaths": [], "avroPaths": [] },
  "storyboards": {
    "enabled": true,
    "roots": ["knowledge-base/storyboards"],
    "maxSourceBytes": 1048576,
    "maxAssetBytes": 524288,
    "writable": true
  }
}
```

- An empty `general.workspaceRoot` means the Git repository the cockpit's own code sits in (a
  development checkout). `COCKPIT_WORKSPACE_ROOT` overrides it for one run.
- `general.fontSize` is the font size of the editors: 10 to 24, anything else reads as 14.
- Settings the cockpit has removed are deleted from the file when it loads (the list is
  `REMOVED_KEYS` in `ConfigService`, plus unknown `infrastructure` keys), and the file is saved
  once; every other value is kept.
- `ai.provider` is `anthropic`, `openai` or `local` (an OpenAI-compatible server at `ai.baseUrl`).
  Keys are never stored here; see [05 · AI](05-ai.md).
- Optional infrastructure keys: `dockerPath`, `kubectlPath`, `kubernetesContext`.
- `storyboards` can also be set with `COCKPIT_STORYBOARDS_ENABLED`, `_ROOTS` (`;`-separated),
  `_WRITABLE`, `_MAX_SOURCE_BYTES` and `_MAX_ASSET_BYTES`, which win over the file.
- What `cockpit.yaml` states wins over these values: the knowledge-base root, the contract paths,
  the storyboard roots and the API template sources. Settings shows them read-only.

## Spec tickets

The files under `specs/` belong to the spec workflow; its CLI (`specs.cli`) writes the ticket
state. The cockpit keeps no copy: it reads through `list --json` and `status --json` and maps the
front matter from snake_case to camelCase (`src/shared/types/specTickets.ts`).

```
specs/
  config.json                   idPrefix, approvals, modules, types, autopilot limits
  changes/<PREFIX>-NNNN-<slug>/
    ticket.md                   front matter + ## Goal + ## Log (CLI-owned)
    proposal.md  design.md  tasks.md  verification.md
    evidence/last-run.json      written by `spec verify`
    evidence/progress.json      where a verification is (local, not in git); read through the CLI
    evidence/<module>-<n>.log   output of each verify command; the cockpit shows the end of a running one
  archive/<PREFIX>-NNNN-<slug>/  finished tickets, same layout
```

`ticket.md` front matter:

```yaml
---
id: DC-0004
title: Overhaul developer-cockpit documentation
type: chore                   # feature | fix | refactor | spike | chore
status: implement             # proposal | design | plan | implement | verify | done | blocked
awaiting:                     # the stage waiting for human approval, if any
autopilot: true
modules: [developer-cockpit]
approvals: [proposal]
owner: A. Rivera
created: 2026-12-11
blocked_from:
blocked_reason:
# only while changes are requested on a stage, until it is submitted again:
# changes_requested: Use one table instead of two
# changes_requested_stage: design
# changes_requested_by: A. Rivera
---
```

`tasks.md` lines the cockpit ticks:

```markdown
- [x] **T-1** Write the failing tests (AC-1, AC-2)
  - files: test/docs/docsCheck.test.ts
  - verify: `npx vitest run test/docs/docsCheck.test.ts` fails (red)
```

The document of the current stage is the only one the cockpit writes, and every write carries the
text the editor loaded, so a file changed on disk meanwhile is never overwritten silently (see
[03 · Views → Spec Tickets](03-views.md#spec-tickets)).

## Knowledge-base documents

Markdown files with optional YAML front matter, read by `KbService` and `RequirementsService`
through `services/markdown.ts`. Only YAML front matter is read. A file that names another language
(`---js`, `---json`) or holds invalid YAML is left out, and a warning in the log names it. The cockpit uses:

| Field | Used for |
|---|---|
| `title` | The tree label and search; the file name when missing. |
| `type` | The Types tree and the Health statistics. |
| `status` | Health statistics; `deprecated` is struck through in the tree. |
| `id`, `maturity` | Ordering and grouping in the Types tree (requirements, capabilities). |
| everything else | Shown in the front-matter panel. |

`index.md` and `log.md` are navigation files: they are not counted or listed in the Types tree.
The checker named in `knowledgeBase.checkScript` defines the project's own rules for the rest.

## Requirements

`RequirementsService` reads these folders of the main knowledge base (`kbLayout.ts`). Ids default to
the file name.

| Folder | Front matter | Read from the body |
|---|---|---|
| `capabilities/` | `title`, `description`, `maturity` (implemented, partial, planned), `status`, `commands` | Linked use-case and requirement ids |
| `capabilities/use-cases/` | `id`, `title`, `description`, `actors`, `capability` | `## Preconditions`, `## Postconditions`, `## Main Flow`, `## Alternative Flows` lists; requirement ids |
| `capabilities/functional-requirements/` | `id`, `title`, `description`, `priority` (must, should, could, wont), `status`, `implementation` (implemented, partial, not-implemented), `capability` | |
| `capabilities/non-functional-requirements/` | `id`, `title`, `description`, `category`, `metric`, `target`, `implementation`, `capability` | |
| `capabilities/actors/` | `title`, `kind` (human, system, external), `description` | `## Responsibilities` list |

`status` is `draft`, `stable` or `deprecated`.

## API Explorer files

**Templates** use the VS Code REST Client `.http` format, so one file works in both tools. The
cockpit reads this subset:

- A line starting with `###` starts a new request; `# @name X` names it.
- `#` and `//` lines are comments.
- `@name = value` lines declare file variables for the whole file (the last declaration wins).
- In each request, the first other non-empty line is `METHOD URL [HTTP/1.1]` (a bare URL means
  GET). Header lines follow up to the first blank line; the rest is the body. Picking a template
  fills the editor's headers from those lines, so a template's `content-type` (for example
  `application/x-www-form-urlencoded` for a token request) is sent as written. Without one, a body
  is sent as `application/json`.

```http
@baseUrl = http://localhost:8000/v1

###
# @name Create basket
POST {{baseUrl}}/baskets HTTP/1.1
content-type: application/json

{ "id": "{{$guid}}", "createdAt": "{{$datetime iso8601}}", "items": [] }
```

Variables resolved when a request is sent: `{{$guid}}`, `{{$datetime iso8601}}`, `{{$timestamp}}`,
`{{$randomInt min max}}`, file variables (recursively, up to depth 5) and request variables.

A request variable reads the last response of a template named with `# @name`:
- `{{token.response.body.access_token}}`: a value from the body, by a dot path with `[n]` indices.
  A leading JSONPath `$.` is accepted.
- `{{token.response.body.*}}`: the whole body.
- `{{token.response.headers.Location}}`: a header, matched without regard to case.

The responses are held in memory until the cockpit restarts. A request that uses a request
variable before its request was sent is not sent; the error names the request to send first.
Environments, `$dotenv` and `$processEnv` are not supported and are reported as unresolved.

**History** (`api-explorer-history.json`, type `HistoryEntry` in `src/shared/apiExplorer.ts`): the
newest 100 requests, each with time, label, method, path and URL, status (or `null` when no response came back, with `refused: true` when the cockpit refused to
send), duration and the request as sent. Bodies over 64 KB are stored truncated
(`truncated: true`). The values of credential headers (`Authorization`, `Cookie`, API keys,
tokens) are not stored.
