# 02 · Architecture

![Developer Cockpit architecture](images/architecture.svg)

## Layers

The cockpit is one Electron app with the usual three layers. Each layer has its own folder and
tsconfig.

| Layer | Folder | Runs as | Responsibility |
|---|---|---|---|
| Main process | `src/main/` | Node (CommonJS, `tsconfig.node.json`) | Services, IPC handlers, the file watcher, the events, the window and the menu. Everything that touches files, processes or the network. |
| Preload | `src/main/preload.ts` | Isolated bridge | Exposes `window.cockpit.<area>.<method>`, each a thin `ipcRenderer.invoke` of one channel; `events.subscribe` listens to `cockpit:event`. |
| Renderer | `src/renderer/` | Chromium, sandboxed (`tsconfig.json`, Vite) | React 19 views in `views/<area>/`, zustand stores in `stores/`, helpers in `lib/`, UI parts in `components/`. |
| Shared | `src/shared/` | Both | Types of every IPC call and event (`types/`), the `cockpit.yaml` schema (`projectConfig.ts`), parsers used on both sides. |

The window is created with `contextIsolation`, `sandbox` and no `nodeIntegration`. The renderer's
Content Security Policy allows scripts and connections only from and to the app itself, and
images from the app, `data:` and the `storyboard-asset:` scheme. Monaco is
bundled (`src/renderer/lib/monaco.ts`), never loaded from a CDN. Mermaid is loaded on first use.

Only the cockpit's own page gets the API (`src/main/security/`):

- **The window never leaves that page.** `guardWindow` blocks every other navigation and every new
  window. A link to an `http` or `https` address opens in the user's browser; other schemes are
  refused with a `[shell]` warning (`openExternalSafely`, also used by `shell:openExternal` and the
  Help menu).
- **Every channel checks its caller.** `registerAllIpc` passes the handlers a wrapped `ipcMain`
  (`trustedIpc`): a call that does not come from the top frame of the main window, showing the
  cockpit's page, is refused with an `[ipc]` warning. It rejects, the one exception to *no throws*.

Electron was chosen over a web app because the cockpit runs local CLIs (`git`, `docker`, `kubectl`,
the spec CLI), watches the workspace and keeps secrets with the OS account; a browser would need
a local server for all of that anyway.

## Window layout

- **Sidebar**: the 16 views in five groups (Development, Source Control, Knowledge, Infrastructure,
  System), declared once in `src/renderer/stores/navigation.ts` → `NAV_ITEMS`. The logo heads it, in
  the theme's colours (`src/renderer/components/Logo.tsx`). It collapses to icons; the logo's mark
  is then the button that expands it. One view is shown at a time; stores keep each view's state
  while you switch. The active view's entry is marked by a bar at its left edge and
  `aria-current="page"`.
- **Content area**: the active view. Views with a list and a detail use a master-detail layout;
  wider views (Spec Tickets, Storyboards) use the whole area with a side rail.
- **Status bar**: the event connection, the workspace root, the signals indicator (unseen
  spec-ticket signals; a click opens the Dashboard) and the workspace selector (project name and
  GitHub `owner/name`).
- **Command palette**: Ctrl/Cmd+K, fuzzy search over the views and the storyboard commands (open, new, present).
- **Menu**: hidden until Alt is pressed. The Help menu lists the project's `links` from
  `cockpit.yaml`.
- **Themes**: Light, Dark, Matador, Jurassic, Abyss and Sandstone; System is Light or Dark, whichever the
  desktop prefers, and follows its changes.
  - Each theme is a block of CSS variables, `[data-theme='<id>']`, in `src/renderer/styles/globals.css`.
    The document carries `data-theme` and the class `light` or `dark`, the theme's base. The base decides
    the `dark:` styles, the stage colours and the editor and diagram themes.
  - Views use theme colours only: `success`, `warning`, `destructive` and `info` for status, `highlight` for
    categories, `primary` for fills and `link` for text in the accent colour. Text on a tint of its own
    colour uses a tint of at most 15 %. `test/renderer/themeClasses.test.ts` lists the exceptions.
  - A new theme needs a block in the stylesheet and an entry in `THEMES` (`src/shared/types/config.ts`).
    `test/renderer/themeColors.test.ts` checks that it is complete and readable.

## IPC

Each area has an `ipc/<area>.ipc.ts` in the main process that registers `ipcMain.handle('<area>:<method>', …)`
handlers (the Kubernetes area's channels are `k8s:*`, the key store's `ai:keys:*`). `preload.ts` binds them to `window.cockpit.<area>.<method>`, and
`src/shared/types/ipc.ts` types the whole API.

| `window.cockpit.…` | Handler file | Service(s) |
|---|---|---|
| `config` | `config.ipc.ts` | `ConfigService`, `ProjectConfigService` |
| `workspaces` | `workspaces.ipc.ts` | `WorkspacesService`, `workspaceSwitch.ts` |
| `kb` | `kb.ipc.ts` | `KbService`, `OkfCli` |
| `requirements` | `requirements.ipc.ts` | `RequirementsService` |
| `fs` | `fs.ipc.ts` | `FsService` |
| `git` | `git.ipc.ts` | `GitService` (simple-git) |
| `ci` | `ci.ipc.ts` | `CiService`, `GitHubActionsProvider`, `CiTokenStore` |
| `specs` | `specs.ipc.ts` | `SpecsService`, `CodeGenService` (Contracts) |
| `specTickets` | `specTickets.ipc.ts` | `SpecTicketsService`, `SpecCli` |
| `apiExplorer` | `apiExplorer.ipc.ts` | `ApiCatalogService`, `ApiTemplateService`, `ApiHistoryService`, `HttpRequestService` |
| `storyboards` | `storyboards.ipc.ts` | `src/main/storyboards/*` |
| `ai` (with `ai.keys`) | `ai.ipc.ts`, `aiKeys.ipc.ts` | `src/main/ai/*` |
| `docker` | `docker.ipc.ts` | `DockerService`, `DockerFreshness` |
| `k8s` | `kubernetes.ipc.ts` | `KubernetesService` |
| `monitor` | `monitor.ipc.ts` | `MonitorService` |
| `shell` | `shell.ipc.ts` | opens http(s) addresses in the browser, shows files in their folder |
| `events` | – (`windowBroadcast.ts`) | the only area that listens: `subscribe` receives the events below |

Rules every handler follows (architecture policies P-03 … P-05):

- **Typed results, no throws.** A service returns `{ ok, code?, message?, … }` or a typed value,
  logs failures with an `[area]` prefix, and the view shows the reason.
- **No shell.** CLIs run through `execFile`/`spawn` with an argument list, with timeouts, behind
  an injectable runner so tests use fakes. Values from the renderer, labels or files are validated
  before they become arguments; Git gets file names after `--`.
- **Paths stay inside.** File services resolve paths against the workspace (or the configured
  roots) and refuse anything that escapes them. `services/containedPath.ts` also follows symbolic
  links, for the File Explorer.

## Services

| Service | File | Responsibility |
|---|---|---|
| `ConfigService` | `services/ConfigService.ts` | Loads and saves the personal `config.json`, fills defaults, lays the project's `cockpit.yaml` settings over it, resolves the workspace root. |
| `ProjectConfigService` | `services/ProjectConfigService.ts` | Reads and validates `cockpit.yaml` (zod schema in `src/shared/projectConfig.ts`); re-reads it when it changes; never throws. |
| `WorkspacesService` | `services/WorkspacesService.ts` | The repositories the workspace selector offers. A switch rebinds every service, the watcher and the menu, then reloads the window (`workspaceSwitch.ts`). |
| `WatcherService` | `services/WatcherService.ts` | chokidar on the knowledge bases, `cockpit.yaml`, the project's `watch` list and storyboard roots; debounces and broadcasts events. |
| `TicketFoldersWatcher` | `services/TicketFoldersWatcher.ts` | Watches `specs/changes` and `specs/archive` for `WatcherService` without locking them: one recursive handle on `specs` on Windows and macOS, chokidar elsewhere. Waits for `specs` when it does not exist, and reopens after a failure. |
| `SpecTicketsService`, `SpecCli` | `services/` | Lists and reads tickets through `spec list/status/gate --json`, runs workflow actions, saves stage documents and ticks tasks with conflict checks. |
| `KbService`, `OkfCli` | `services/` | Scans the knowledge base and additional roots, builds the folder and type trees, searches with Fuse.js; runs the project's knowledge-base checker. |
| `kbLiveRefresh` | `services/KbLiveRefresh.ts` | Rescans the Knowledge Base view's and the assistant's copies of the knowledge base when their files change on disk, then sends `kb:changed`. |
| `RequirementsService` | `services/RequirementsService.ts` | Reads capabilities, use cases, actors and requirements from the folders in `kbLayout.ts`. |
| `SpecsService`, `CodeGenService` | `services/` | Contract files under `specs.openApiPaths` / `specs.avroPaths`: list, validate, save, parse the domain model; run the project's `codegen` commands. |
| `ApiCatalogService`, `ApiTemplateService`, `ApiHistoryService`, `HttpRequestService` | `services/` | API Explorer: operations and schemas from `apiExplorer.apis`, `.http` templates, request history, sending requests. |
| `FsService` | `services/FsService.ts` | Workspace file tree and file contents for the File Explorer, as `FsResult`; refuses paths and links that lead outside. |
| `GitService` | `services/GitService.ts` | Status, log, diffs, branches; create, check out and delete branches. |
| `CiService`, `GitHubActionsProvider`, `CiTokenStore` | `services/ci/` | GitHub Actions runs, jobs, workflow graphs and logs for the `origin` repository; the encrypted CI token. `CiProvider` is the seam for other providers. |
| `DockerService`, `DockerFreshness` | `services/` | Containers, stats and logs from the `docker` CLI; image age and staleness against compose build contexts. |
| `KubernetesService` | `services/KubernetesService.ts` | Contexts, nodes, namespaces, pods, deployments, services and pod logs through `kubectl`. |
| `MonitorService` | `services/MonitorService.ts` | Health checks (`http`, `spring-actuator`, `tcp`), PromQL queries for the Monitoring view. |
| Storyboards | `src/main/storyboards/` | Scan, parse, write, evidence and drift, link index, exports, SVG safety, AI assists. See [06 · Storyboards](06-storyboards.md). |
| AI | `src/main/ai/` | Provider adapters, the assistant's tool loop, MCP tools, KB chat, encrypted keys, usage. See [05 · AI](05-ai.md). |

`src/main/index.ts` creates the services, registers every IPC area and owns the window.

## Events

The main process sends events to its own window as Electron messages on `cockpit:event`
(`src/main/windowBroadcast.ts`). No port is opened, so nothing outside the cockpit can listen, and
several cockpits run side by side, each with its own events. An event sent while the page loads is
lost; the views read their data when they open. The renderer's event bus
(`src/renderer/lib/event-bus.ts`) subscribes through `window.cockpit.events.subscribe` and
dispatches to subscribers (`useEventBus`).

| Event | Sent by | When |
|---|---|---|
| `file:changed`, `file:created`, `file:deleted` | `WatcherService` | A watched file changed (debounced 300 ms per path). |
| `specs:tickets-changed` | `WatcherService` | Anything under `specs/changes` or `specs/archive` changed, except the logs of a verify run (`evidence/*.log`); one event per burst. |
| `storyboards:changed` | storyboards | A storyboard root changed, or its configuration did. |
| `kb:changed` | `kbLiveRefresh` | A Markdown file or folder under a knowledge base root changed, and the knowledge base was rescanned; one event per burst. |
| `connection:status` | event bus | The page started or stopped receiving events. |
| `ai:message`, `ai:tool-call`, `ai:tool-result`, `ai:done`, `ai:error` | AI | Streaming events of an assistant or KB-chat run, scoped by `runId`. |

The types are in `src/shared/types/events.ts`; each one has a sender in the table above. Git Overview and the API Explorer refresh on `file:changed`; the Dashboard, Spec Tickets and the status bar on `specs:tickets-changed`; Storyboards on `storyboards:changed`; the Knowledge Base on `kb:changed`; other views re-read when they open or on Refresh. Events travel only from the main process to the
page; actions are IPC calls.

## Configuration

Two sources, merged by `ConfigService`:

- **`cockpit.yaml`** in the workspace: what the project is (knowledge base, spec CLI, contracts,
  code generators, APIs, services to monitor, links). Committed with the project. Settings it states
  are read-only in Settings.
- **`~/.developer-cockpit/config.json`**: the user's own settings (workspace root and saved
  workspaces, theme, AI provider, Docker and Kubernetes options). Override the folder with
  `COCKPIT_CONFIG_DIR`.

Both are described in [04 · Data model](04-data-model.md).

## Build, test and packaging

| Command | What it does |
|---|---|
| `npm run dev` | Copies the Excalidraw assets, starts Vite on port 5180 and Electron with the compiled main process. |
| `npm run build` | `tsc -p tsconfig.node.json` (main) and `vite build` (renderer) into `dist/`. |
| `npm run package` | Build, then installers with electron-builder (`electron-builder.yml`, NSIS on Windows) into `release/`. The app id is `io.github.tbaderts.developer-cockpit` (also the shortcuts' AppUserModelID, so a taskbar pin from an older build may need re-pinning once). `nsis.guid` is pinned to the GUID of the previous id, so a new installer upgrades an existing install in place. Settings do not depend on either: they stay in `~/.developer-cockpit/`. The app icon is `src/renderer/public/icon.png`, for the installers and the window (`src/main/windowIcon.ts`); it is `spec/images/icon.svg` rendered at 1024 × 1024. |
| `npm test` | Vitest: `test/main/` (node), `test/renderer/` (jsdom), `test/shared/`, `test/docs/`; then the `.perf.test` files. |
| `npm run typecheck` | Both tsconfig projects, no emit. |
| `npm run test:e2e` | Build, then Playwright against the built Electron app (`e2e/`). |
| `npm run check:storyboards` | The storyboard content gate (see [06 · Storyboards](06-storyboards.md)). |
| `node scripts/docs-check/docs-check.mjs` | The documentation check (see [`scripts/docs-check`](../scripts/docs-check/README.md)). |

CI (`.github/workflows/ci.yml`) runs typecheck, unit tests, perf tests, the build and the
documentation check on every push to `main` and every pull request.

## Adding a view

Follow an existing one end to end, for example Docker or Kubernetes:

1. Types in `src/shared/types/<area>.ts` and the channels in `ipc.ts`.
2. A service in `src/main/services/` with an injectable runner, returning typed results.
3. `src/main/ipc/<area>.ipc.ts`, registered in `index.ts`, and the bridge in `preload.ts`.
4. A store in `src/renderer/stores/<area>.ts` and the view in `src/renderer/views/<area>/`.
5. A `NAV_ITEMS` entry. The documentation check then requires the view in the README's Features
   section, and P-09 asks for its section in [03 · Views](03-views.md).
6. Tests in `test/main/` and `test/renderer/`.
