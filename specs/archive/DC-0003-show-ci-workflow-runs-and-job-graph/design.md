# Design — DC-0003: Show CI workflow runs and job graph

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **Source Control today** is local only: `src/main/services/GitService.ts` (status, log, diff,
  branches through `git`), `src/main/ipc/git.ipc.ts` (`git:*`, cached service reset on a workspace
  switch by `resetGitIpc`), `src/renderer/stores/git.ts`, views `views/git-overview/*`
  (`CommitLog.tsx` renders `GitLogEntry[]` as a table) and `views/branch-manager/*`
  (`BranchList.tsx` renders local and remote `GitBranch` rows). Navigation entries live in
  `src/renderer/stores/navigation.ts` (`NAV_ITEMS`, `ViewId`), icons in
  `components/layout/Sidebar.tsx`, view mapping in `components/layout/ContentArea.tsx`.
- **Closest example (external system, read-only, polled):** SPEC-0085 Kubernetes —
  `KubernetesService` (injected `execFile`, typed `K8sResult<T>` `{ ok, code?, message?, data? }`,
  never throws), `kubernetes.ipc.ts` (argument checks, `INVALID` result), `stores/kubernetes.ts`
  (`refresh()` skips while `busy`, stale-answer guard after a selection change, `connectionLost`
  keeps the last data), `views/kubernetes/KubernetesView.tsx` (interval in an effect, cleared on
  unmount). Tests: `test/main/KubernetesService.test.ts`, `test/main/kubernetes.ipc.test.ts`,
  `test/renderer/KubernetesView.test.tsx`.
- **Secrets:** SPEC-0063 `src/main/ai/KeyStore.ts` stores AI provider keys encrypted with
  Electron `safeStorage` through the `KeyCrypto` seam (`electronKeyCrypto`), in
  `~/.developer-cockpit/ai-keys.json`, atomic write, never logs a key; IPC `ai:keys:*` is
  write-only for the renderer (`AiKeysSection.tsx`, `aiKeys.ipc.test.ts`).
- **Repository identity:** `WorkspacesService.githubRepo(url)` (DC-0002) turns a github.com
  `origin` URL into `owner/name` (exported, tested). The `origin` URL is read with
  `git -C <dir> remote get-url origin` via `execFile`.
- **Graphs:** `components/MermaidDiagram.tsx` renders Mermaid source (`securityLevel: 'strict'`,
  lazy-loaded, zoom/full screen via `MermaidZoomDialog`).
- **Dependencies already present:** `yaml` 2.9.1 (parses `cockpit.yaml`), `mermaid`, `zustand`,
  `lucide-react`. Node 22's global `fetch` is available in the main process.
- Knowledge read: `spec/03-features.md` §5 *SCM Browser → Pipelines*, `spec/08-extension-points.md`
  §1.1 `SCMAdapter` (pipeline methods `listPipelines`, `getPipeline`, `getPipelineJobs`,
  `getJobLog`), README Source Control row, `specs/project.md`, architecture policies P-01…P-09.

## Approach

A new **CI area** built as a sibling of Kubernetes, with HTTP instead of a CLI.

```mermaid
flowchart LR
  subgraph renderer
    BV[BuildsView] --> CS[stores/ci.ts]
    BL[BranchList badges] --> CS
    CL[CommitLog badges] --> CS
    ST[Settings CiTokenSection] --> P
    CS --> P[window.cockpit.ci]
    BV --> G[lib/ciGraph.ts → MermaidDiagram]
  end
  P -- preload IPC ci:* --> IPC[ipc/ci.ipc.ts]
  IPC --> SVC[services/ci/CiService.ts]
  SVC --> TOK[services/ci/CiTokenStore.ts]
  SVC -->|gh auth token| GH[(gh CLI)]
  SVC -->|git remote get-url origin| GIT[(git)]
  SVC --> PR[services/ci/GitHubActionsProvider.ts]
  PR -->|fetch + ETag cache| API[(api.github.com)]
```

### Main process (`src/main/services/ci/`)

1. **`CiProvider` interface** (`CiProvider.ts`), modelled on the pipeline half of the planned
   `SCMAdapter`:
   ```ts
   export interface CiProvider {
     readonly id: CiProviderId;                       // 'github'
     runs(repo: string, branch: string | undefined, token: string | undefined): Promise<CiResult<CiRun[]>>;
     run(repo: string, runId: number, token: string | undefined): Promise<CiResult<CiRunDetail>>;
     jobLog(repo: string, jobId: number, token: string | undefined): Promise<CiResult<string>>;
   }
   ```
2. **`GitHubActionsProvider`** (`GitHubActionsProvider.ts`), constructor `(fetch: FetchLike)`:
   - Common request: base `https://api.github.com`, headers `Accept: application/vnd.github+json`,
     `X-GitHub-Api-Version: 2022-11-28`, `User-Agent: developer-cockpit`, and
     `Authorization: Bearer <token>` when a token is given. `AbortSignal.timeout(10_000)`.
   - **ETag cache**: a `Map<url+authKind, { etag, body }>` (max 200 entries, oldest dropped). A
     request sends `If-None-Match`; a `304` returns the cached body (GitHub does not count 304s
     against the rate limit). This keeps 10 s polling within the unauthenticated 60 req/h limit
     when nothing changes.
   - `runs`: `GET /repos/{repo}/actions/runs?per_page=50[&branch=<b>]` (query built with
     `URLSearchParams`) → `CiRun[]` sorted newest first by `created_at`.
   - `run`: `GET /repos/{repo}/actions/runs/{id}` and `GET …/runs/{id}/jobs?per_page=100` →
     jobs with steps (ordered by `number`); then the **job graph**: `GET
     /repos/{repo}/contents/{run.path}?ref={run.head_sha}` (base64 YAML) parsed with `yaml`;
     `edges` from `jobs.<key>.needs` (string or list). YAML job keys are mapped to API jobs by
     display name (`jobs.<key>.name ?? key`): exact match, or API name starting with
     `"<display> ("` (matrix) or `"<display> / "` (reusable workflow). Every API job mapped to a
     needed key gets an edge to every API job mapped to the needing key. If the file cannot be
     fetched or parsed, `graphSource: 'none'` and `edges: []` (jobs still shown).
     `finished` = jobs with state not `queued`/`in_progress`; `total` = jobs.length.
   - `jobLog`: `GET /repos/{repo}/actions/jobs/{id}/logs` (fetch follows the 302), text split on
     `/\r?\n/`, last **200** lines joined with `\n`.
   - **State normalisation** (`toState(status, conclusion)`): `completed` + `success|neutral` →
     `success`; + `failure|timed_out|action_required|startup_failure` → `failure`; +
     `cancelled|stale` → `cancelled`; + `skipped` → `skipped`; `in_progress` → `in_progress`;
     anything else (`queued`, `waiting`, `pending`, `requested`) → `queued`.
   - **HTTP errors → codes**: 401 → `auth`; 403/429 with `x-ratelimit-remaining: 0` →
     `rate_limited` (message includes the reset time from `x-ratelimit-reset`); other 403 → `auth`;
     404 → `not_found` ("Repository not found or no access — a token may be needed for private
     repositories"); fetch rejection/timeout → `unavailable`; bad JSON → `parse_error`.
     `console.warn('[ci] …')` for each failure, never with the token or headers.
3. **`CiTokenStore`** (`CiTokenStore.ts`): one token, encrypted through the existing `KeyCrypto`
   seam, file `ci-token.json` (`{ version: 1, github?: <base64 cipher> }`) in the config dir; same
   rules as `KeyStore` (atomic temp+rename, mode 0600, unreadable file never treated as empty,
   1–4096 chars on one line, `encryption-unavailable` when safeStorage is off). Methods `has()`,
   `get()`, `set(token)`, `clear()`, `isAvailable()`.
4. **`CiService`** (`CiService.ts`), constructor
   `({ fetch, execFile, tokens, workspaceRoot: () => string, gitPath = 'git', ghPath = 'gh' })`:
   - `repo()`: `git -C <root> remote get-url origin` (execFile, no shell, 5 s timeout) →
     `githubRepo()` (imported from `WorkspacesService`). Cached per workspace root; `reset()`
     clears it. No github.com origin → `{ ok: false, code: 'no_repo' }`.
   - `token()`: saved token (`tokens.get()`) → source `token`; else `gh auth token` (execFile,
     5 s timeout, stdout trimmed, must match `/^[\w-]{20,255}$/`) → source `gh`, cached 5 min;
     else `undefined` → source `none`. The `gh` lookup failing (ENOENT, not logged in) is silent.
   - `status()`, `runs(branch?)`, `run(id)`, `jobLog(id)`: resolve repo and token, delegate to the
     provider, return its `CiResult`. Wrapped in try/catch → `unavailable` (never throws).
5. **`ipc/ci.ipc.ts`** `registerCiIpc(ipcMain, { configService, tokens, fetch?, execFile? })`,
   validates arguments (branch: string matching `BRANCH = /^[\w./-]{1,255}$/` and not starting with
   `-`; ids: positive safe integers; token: string) → `INVALID` otherwise. Exports `resetCiIpc()`,
   added to `resetCaches` in `src/main/index.ts` (workspace switch). Registered in
   `registerAllIpc()` with the `CiTokenStore` built next to `keyStore`.

### Renderer

6. **Types/preload**: `src/shared/types/ci.ts` (below), `ci` area in `CockpitAPI` and
   `preload.ts`.
7. **`stores/ci.ts`** (zustand): `status`, `runs`, `branchFilter: 'current' | 'all'`,
   `currentBranch`, `selectedRunId`, `detail`, `expandedJobId`, `log` / `logError`, `error`,
   `connectionLost`, `busy`, `badgesLoadedAt`. Actions: `init()`, `refresh()` (skips while `busy`;
   refetches runs and the selected run's detail; stale guard on filter/selection),
   `select(runId)`, `setFilter()`, `expandJob(job)` (loads the log tail when the job's state is
   `failure`), `hasActive()` (any listed run or selected job `queued`/`in_progress`),
   `loadBadges()` (one `ci.runs()` with no branch; skipped if loaded < 30 s ago; failures leave
   badges empty and are not shown), selectors `latestByBranch(name)` and `stateBySha(sha)`.
8. **`views/builds/BuildsView.tsx`**: header with repo, auth source, filter toggle and refresh;
   runs table (workflow, title, branch, short SHA (7), event, state badge, duration); detail pane
   with "n of m jobs finished", `<MermaidDiagram source={jobGraphSource(detail)} />`, job list
   (expand → steps with state and duration; failed job → `<pre>` log tail). Empty/error states
   per `code`. Polling effect: `setInterval(() => { if (hasActive()) refresh(); }, 10_000)`,
   cleared on unmount.
9. **`lib/ciGraph.ts`** `jobGraphSource(detail): string` — `flowchart LR`, nodes `j<jobId>["<label>"]:::<state>`
   (label: name with `"` → `#quot;`, `<`/`>` → `#lt;`/`#gt;`, newlines → space, max 80 chars),
   one `j<a> --> j<b>` per edge, and `classDef` per state (success green, failure red,
   in_progress amber, queued grey, cancelled/skipped muted). Pure function.
10. **`components/CiBadge.tsx`**: small dot + label for a `CiState`, `aria-label="CI: <state>"`.
    `BranchList.tsx` shows `<CiBadge>` for `latestByBranch(name)` (remote names with their
    `<remote>/` prefix stripped); `CommitLog.tsx` adds it in the Hash cell for `stateBySha(hash)`.
    `BranchManagerView` and `GitOverviewView` call `loadBadges()` on mount and on their refresh.
11. **Navigation**: `ViewId` `'builds'`, `NAV_ITEMS` entry `{ id: 'builds', label: 'Builds',
    group: 'Source Control', icon: 'Workflow' }` after Branch Manager; `Workflow` icon in
    `Sidebar.tsx`; `ContentArea.tsx` mapping.
12. **Settings**: `views/settings/CiTokenSection.tsx` beside `AiKeysSection` — shows the current
    source ("Saved token" / "From gh CLI" / "None — public repositories only"), a password input
    with Save and Clear. Never displays the token.

### What-Changes → where

| Proposal bullet | Where |
|---|---|
| Builds view listing runs | `BuildsView`, `stores/ci.ts`, `ci:runs`, `GitHubActionsProvider.runs` |
| Job graph, steps, n of m | `ci:run`, `GitHubActionsProvider.run`, `lib/ciGraph.ts`, `MermaidDiagram` |
| Failed job log tail | `ci:jobLog`, `GitHubActionsProvider.jobLog`, `expandJob` |
| Polling only while active | `BuildsView` effect + `hasActive()` + `refresh()` busy guard |
| Badges | `loadBadges`, `CiBadge`, `BranchList`, `CommitLog` |
| CI token | `CiTokenStore`, `ci:token:*`, `CiTokenSection`, `CiService.token()` |
| Provider-neutral service | `CiProvider`, `CiService` |
| README | Views table, *Builds* section, Settings |

## Contract Changes

No OpenAPI/Avro. The IPC contract gains an additive `ci` area; existing types are unchanged.

`src/shared/types/ci.ts`:

```ts
export type CiProviderId = 'github';
/** Normalised run/job/step state shown in the UI. */
export type CiState = 'queued' | 'in_progress' | 'success' | 'failure' | 'cancelled' | 'skipped';
export type CiAuthSource = 'token' | 'gh' | 'none';

/** Every `ci:*` call resolves to this; never rejects. */
export interface CiResult<T> {
  ok: boolean;
  /** no_repo: origin is not a github.com repository; auth: 401/403; rate_limited: API limit used up;
   *  unavailable: network/timeout; not_found: repo/run/job unknown or not visible; invalid: bad args;
   *  parse_error: unexpected response. */
  code?: 'no_repo' | 'auth' | 'rate_limited' | 'unavailable' | 'not_found' | 'invalid' | 'parse_error';
  message?: string;
  data?: T;
}

export interface CiStatus { provider: CiProviderId; repo: string; auth: CiAuthSource }

export interface CiRun {
  id: number;
  workflow: string;      // workflow name
  title: string;         // display_title
  branch: string;        // head_branch
  sha: string;           // head_sha (full)
  event: string;
  state: CiState;
  createdAt: string;     // ISO
  durationMs: number | null; // run_started_at → updated_at when completed, → now otherwise
  url: string;           // html_url
}

export interface CiStep { number: number; name: string; state: CiState; durationMs: number | null }

export interface CiJob {
  id: number;
  name: string;
  state: CiState;
  startedAt: string | null;
  durationMs: number | null;
  steps: CiStep[];
  url: string;
}

export interface CiRunDetail {
  run: CiRun;
  jobs: CiJob[];
  /** [neededJobId, needingJobId]: an arrow from the job that must finish first. */
  edges: Array<[number, number]>;
  graphSource: 'workflow' | 'none';
  finished: number;
  total: number;
}

export interface CiTokenStatus { saved: boolean; source: CiAuthSource; encryptionAvailable: boolean }
export interface CiTokenSetResult { ok: boolean; code?: 'invalid' | 'encryption-unavailable' | 'storage-failed'; message?: string }
```

`CockpitAPI` addition (`src/shared/types/ipc.ts`) and channels:

```ts
ci: {
  status(): Promise<CiResult<CiStatus>>;                      // 'ci:status'
  runs(branch?: string): Promise<CiResult<CiRun[]>>;          // 'ci:runs'
  run(runId: number): Promise<CiResult<CiRunDetail>>;         // 'ci:run'
  jobLog(jobId: number): Promise<CiResult<string>>;           // 'ci:jobLog' (last 200 lines)
  token: {
    status(): Promise<CiTokenStatus>;                         // 'ci:token:status'
    set(token: string): Promise<CiTokenSetResult>;            // 'ci:token:set'
    clear(): Promise<CiTokenSetResult>;                       // 'ci:token:clear'
  };
};
```

Compatibility: additive only (P-06). No channel returns the token.

## Data & Persistence

- New file `~/.developer-cockpit/ci-token.json` (`{ "version": 1, "github": "<base64 ciphertext>" }`),
  created on first save; absent = no saved token. No migration: nothing existed before.
- `CockpitConfig` / `config.json`: **unchanged** (no new settings fields). `cockpit.yaml`:
  unchanged.
- In-memory only: the provider's ETag cache, the repo cache per workspace root, the 5-minute `gh`
  token cache.
- Rollback: deleting `ci-token.json` removes the token; older cockpit versions ignore the file.

## Events & Messaging

None — the view polls over IPC; no WebSocket events or messages are added.

## Domain, State & Orchestration

- **Run/job state** is the normalised `CiState` (see `toState` above); a run is *active* when
  `queued` or `in_progress`.
- **Polling**: BuildsView interval 10 s; on each tick `refresh()` runs only if `hasActive()`;
  `refresh()` returns immediately while `busy` (no overlap); responses for a filter/selection that
  changed meanwhile are dropped; unmount clears the interval. Manual Refresh always fetches.
- **Validation** (in `ci.ipc.ts`): `branch` optional string `/^[\w./-]{1,255}$/`, not starting
  with `-`; `runId`/`jobId` `Number.isSafeInteger(n) && n > 0`; `token` string (length/line checks
  in `CiTokenStore.set`). Failures → `{ ok: false, code: 'invalid', message: 'Invalid arguments.' }`.
- **Errors** shown by the view (`error` while there is no data; banner "Connection lost — showing
  last data" with `connectionLost` otherwise):
  - `no_repo`: "This workspace's origin is not a GitHub repository."
  - `auth`: "GitHub rejected the token. Check it in Settings → CI."
  - `rate_limited`: "GitHub API rate limit reached; resets at <time>. A token raises the limit."
  - `unavailable`: "GitHub could not be reached."
  - `not_found`: provider message.
  - empty run list: "No workflow runs yet."

## Alternatives & Decisions

- **Decision — HTTP via injected `fetch` in the main process** rather than shelling out to
  `gh api`. `gh` would be an extra required tool and its absence would disable the view; `fetch`
  needs nothing, and the `gh` CLI is used only as an optional token source. Rejected: Octokit
  (`@octokit/rest`): a new dependency for four GET endpoints (P-08).
- **Decision — job dependencies from the workflow YAML at the run's `head_sha`**, parsed with the
  already-present `yaml` package. The jobs API has no `needs`; the alternative of drawing jobs
  without edges loses the graph the goal asks for; using the default-branch workflow file would
  be wrong for older runs. Fallback: no edges.
- **Decision — Mermaid flowchart through the existing `MermaidDiagram`** (zoom/full screen,
  strict security level). Rejected: React Flow / d3 / elkjs — new dependencies and their own
  styling for a small DAG (P-08).
- **Decision — a separate `CiTokenStore`** using the existing `KeyCrypto` seam, rather than adding
  `github` to `AI_PROVIDERS`/`KeyStore`: the AI key list drives the AI settings UI and key
  resolution; mixing a non-AI secret into it would leak into those. Rejected: generalising
  `KeyStore` to arbitrary ids — a refactor of a security-sensitive, well-tested class for one
  token.
- **Decision — token resolution order saved → `gh auth token` → none.** Matches the approved
  proposal; the `gh` token is never stored.
- **Decision — ETag conditional requests** to keep polling cheap (304s are free); rejected: a
  longer interval when unauthenticated (still fine but slower feedback) — kept as fallback only if
  the limit is hit (the view stops polling on `rate_limited` until a manual refresh).
- **Decision — badges come from one runs request (latest 50 runs, all branches)** cached 30 s in
  the store; branches/commits not among them show no badge. Rejected: one request per branch
  (N requests, rate limit).
- **Decision — new sidebar view `builds`** (proposal assumption), named "Builds".
- **No new npm dependencies.**
- **Changed during implementation:** `CiService` takes a ready `CiProvider` (`{ provider, execFile,
  tokens, workspaceRoot }`) instead of `fetch`; `ci.ipc.ts` builds the `GitHubActionsProvider` with
  `fetch`. This keeps `CiService` provider-neutral and its tests free of HTTP fakes. `ci.ipc.ts`
  also accepts a ready `service` as a test seam. No behaviour or contract change.
- **Changed during implementation:** the Builds view's branch filter starts at **All branches**
  (the badges and a fresh clone without pushed branches make that the more useful default); the
  **Current branch** filter is one click away. No AC change (AC-1 requires the filter, not its default).
- **Changed during verification (own review):** GitHub exempts 304 answers from the rate limit only
  for authenticated requests, so the ETag cache alone does not protect the unauthenticated
  60 req/h. Without a token (`auth: 'none'`) the view now polls every **60 s** instead of 10 s, and
  the provider remembers each workflow file per `repo@sha:path` (immutable), so polling a run costs
  three requests (runs, run, jobs) instead of four. Tests: `BuildsView.test.tsx#polls every 60 s without a token…`,
  `GitHubActionsProvider.test.ts#run reads the workflow file of a commit only once`. README
  corrected. AC-4 unchanged (it names "the polling interval", not a number). Even at 60 s, a
  selected active run costs about 180 requests an hour without a token, more than GitHub's 60: the
  view then gets `rate_limited` and pauses polling (now also when the run detail is the request
  that hit it) until a manual Refresh. A token is the real fix and the README says so.
- **Changed during verification (spec-reviewer findings):**
  - Opening the view re-reads the CI status (token source → header and poll interval) and the
    checked-out branch; every refresh and every filter change re-reads the branch, so "Current
    branch" follows a checkout (`refresh({ reinit })`, `readBranch`).
  - All store requests run through one serial queue: poll ticks are skipped while one is busy, user
    actions (filter, selection, job log) wait for it, so requests never overlap.
  - A filter change clears the previous filter's runs, so a failure never shows them under the new
    label. After data, only `unavailable` is shown as "Connection lost"; other codes show their own
    message ("… Showing the last data.").
  - `ci:runs` accepts every git branch name (no leading `-`, no control characters, ≤ 255); the
    value only reaches GitHub through `URLSearchParams`.

## Risks & Mitigations

- **Rate limit (60/h unauthenticated)** → ETag 304s, polling only while active, stop polling on
  `rate_limited`, message suggests a token. Covered by AC-4/AC-7 tests.
- **Token leakage** → token only in main process; never in IPC results, logs, or error messages
  (tests assert log lines and results do not contain the token, AC-6).
- **Mermaid injection via job names** → node ids are `j<numericId>`, labels escaped, strict
  security level; unit-tested in `ciGraph.test.ts`.
- **Overlapping/stale polls** → busy guard, stale guard, interval cleared on unmount (AC-4 test).
- **Workspace switch** keeps the old repo → `resetCiIpc()` in `resetCaches`.
- **Large logs** → only the last 200 lines are returned over IPC.
- **Windows** → `\r\n` in git/gh output trimmed; log split on `/\r?\n/`.
- **Job name ↔ YAML key mismatch** (expressions in `name:`) → those jobs simply have no edges.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (main) | `test/main/GitHubActionsProvider.test.ts#runs maps and sorts runs newest first` / `#runs passes the branch filter` | Fake fetch: runs mapped to `CiRun` (workflow, branch, sha, state, duration), newest first; `branch=` query when filtering |
| AC-1 | component | `test/renderer/BuildsView.test.tsx#lists runs with workflow, branch, short sha, state and duration` / `#current-branch filter asks for the checked-out branch` | Table rows; filter calls `ci.runs(<current branch>)` |
| AC-2 | unit (main) | `GitHubActionsProvider.test.ts#run builds edges from workflow needs` / `#run maps matrix and reusable job names` / `#run without a readable workflow has no edges` / `#run counts finished jobs` | Edges from `needs`, `graphSource`, `finished`/`total` |
| AC-2 | unit (renderer) | `test/renderer/ciGraph.test.ts#one node per job with its state class` / `#one edge per dependency` / `#escapes labels` | Mermaid source content |
| AC-2 | component | `BuildsView.test.tsx#selecting a run shows the job graph and n of m jobs finished` | `MermaidDiagram` gets the source; header text |
| AC-3 | unit (main) | `GitHubActionsProvider.test.ts#steps ordered with state and duration` / `#jobLog returns the last 200 lines` | Step order/state/duration; log tail length, `\r\n` handled |
| AC-3 | component | `BuildsView.test.tsx#expanding a job lists its steps` / `#a failed job shows its log tail` | Steps listed; `ci.jobLog` called only for failed jobs; `<pre>` content |
| AC-4 | component (fake timers) | `BuildsView.test.tsx#polls every 10 s while a run is active` / `#stops polling when all runs completed` / `#no requests after unmount` / `#ticks never overlap` | Call counts on `ci.runs`/`ci.run` across timer advances |
| AC-4 | unit (main) | `GitHubActionsProvider.test.ts#sends If-None-Match and reuses the body on 304` | ETag behaviour |
| AC-5 | component | `test/renderer/CiBadges.test.tsx#branch rows show the latest run state` / `#remote branch names match without the remote prefix` / `#commit rows show the run state for their sha` / `#rows without a run show no badge` | `CiBadge` presence and `aria-label` |
| AC-6 | unit (main) | `test/main/CiService.test.ts#uses the saved token` / `#falls back to gh auth token` / `#unauthenticated without either` / `#never logs or returns the token` | `Authorization` header per case; spy on `console.warn` and results |
| AC-6 | unit (main) | `test/main/CiTokenStore.test.ts#set, has, get, clear round trip encrypted` / `#refuses invalid tokens` / `#encryption unavailable` / `#unreadable file is not treated as empty` | Store behaviour with fake `KeyCrypto` |
| AC-6 | unit (main) | `test/main/ci.ipc.test.ts#token status never contains the token` | `ci:token:status` result shape |
| AC-6 | component | `test/renderer/SettingsCiToken.test.tsx#saves and clears the token and shows its source` | Settings section |
| AC-7 | unit (main) | `GitHubActionsProvider.test.ts#maps 401, 403 rate limit, 403, 404, network error and bad JSON to codes` / `CiService.test.ts#non-GitHub origin returns no_repo` | Codes and messages |
| AC-7 | unit (main) | `ci.ipc.test.ts#every channel resolves with invalid on bad arguments` / `#a throwing service resolves unavailable` | Never rejects |
| AC-7 | component | `BuildsView.test.tsx#shows a message per error code` / `#keeps the last runs on a failed refresh` / `#shows no runs yet` | UI states |
| AC-8 | unit (main) | `test/main/noProjectSpecifics.test.ts` (existing, unchanged) and `test/main/ConfigService.test.ts` (existing; `CockpitConfig` unchanged, so existing settings files load as before) | Project neutrality, settings compatibility |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | The repository is derived from the workspace's `origin`; only the public `api.github.com` host is named. `noProjectSpecifics.test.ts` stays green. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | comply | Only GET requests; no re-run/cancel. The only write is the user's own token in Settings (local, not the external system). |
| P-03 | The renderer reaches the system only through preload IPC | comply | `window.cockpit.ci.*` → `ci.ipc.ts`; types in `src/shared/types/ci.ts`; renderer has no Node or `fetch` to GitHub. |
| P-04 | External commands run without a shell, with validated arguments | comply | `git remote get-url origin` and `gh auth token` via injected `execFile` with fixed argument lists; renderer values (branch, ids) are validated and only reach URLs through `URLSearchParams` / numeric ids. |
| P-05 | IPC handlers resolve to typed results and never throw | comply | `CiResult<T>` everywhere, try/catch in `CiService`, `[ci]` log prefix, store keeps last data (`connectionLost`). |
| P-06 | Settings and contracts evolve compatibly | comply | No `CockpitConfig` change; IPC additive `ci` area; token in a new separate file. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Test Strategy maps each AC to vitest tests written before implementation (plan orders tests first). |
| P-08 | Simplicity and dependencies | comply | No new npm dependency (`fetch`, `yaml`, `mermaid` already present); decisions above record rejected Octokit and graph libraries. |
| P-09 | Documentation follows behaviour | comply | README views table (Source Control row adds Builds), new *Builds* section incl. token and rate limits; `spec/03-features.md` §5 Pipelines note. |

## Knowledge Base Updates

- `README.md`: Views table Source Control row "Git Overview, Branch Manager, Builds" with a
  one-line description; new `## Builds` section (what it shows, GitHub-only, token order
  saved → `gh` → none, rate limits, polling, badges); Settings mention of the CI token.
- `spec/03-features.md` §5 *Pipelines*: note that the pipelines part is implemented as the
  read-only *Builds* view for GitHub Actions (DC-0003), with PRs/issues still planned.
