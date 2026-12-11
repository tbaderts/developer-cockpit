# Developer Cockpit — project guide for the spec workflow

The `spec-*` skills and the spec-reviewer read this file for what is specific to this repository.

## Where to read first

- `README.md`: purpose, architecture, the views, how to run it, `cockpit.yaml` and settings.
- `spec/README.md` and the documents it indexes: `01-overview`, `02-architecture` (layers, IPC,
  services, events), `03-views` (each view's behaviour), `04-data-model` (`cockpit.yaml` keys,
  personal settings, files read and written), `05-ai`, `06-storyboards`.
- Docs follow behaviour (P-09): a change to a view, an IPC area, a service or a `cockpit.yaml` key
  updates the README and the `spec/` document that describes it. `node scripts/docs-check/docs-check.mjs`
  (also a CI job) fails when a sidebar view or a top-level `cockpit.yaml` key is missing from the
  README, a link is broken or a diagram breaks the SVG rules.
- Architecture policies: `specs/policies/architecture-policies.md` (P-01 … P-09).
- Tickets for the cockpit made before SPEC-0086 live in the oms repository (`oms/specs/archive/`,
  SPEC-0002 … SPEC-0085). Their designs explain many existing decisions.

## Structure and closest examples

- Electron with three layers:
  - `src/main/`: services in `services/`, IPC handlers in `ipc/`, registration in `index.ts`,
    `preload.ts`;
  - `src/shared/types/`: the IPC and config shapes;
  - `src/renderer/`: React views in `views/<area>/`, zustand stores in `stores/`, helpers in `lib/`.
- A view of an external system: `DockerService` + `docker.ipc.ts` + `stores/docker.ts` +
  `views/docker/DockerView.tsx`; or `KubernetesService` and its siblings (SPEC-0085).
- Reading project files: `KbService` (knowledge base) and `SpecTicketsService` (runs the project's
  spec CLI through `SpecCli`).
- Settings: `ConfigService` (personal settings in `~/.developer-cockpit/config.json`) and
  `ProjectConfigService` (`cockpit.yaml`, zod schema in `src/shared/projectConfig.ts`).

## Contracts and code generation

None. The IPC contract is the TypeScript types in `src/shared/types/` (`ipc.ts` lists every
channel). `dist/` is build output, and `src/renderer/public/excalidraw-assets/` is copied in by a
script: never edit either.

## Tests

- vitest: `test/main/` (node) and `test/renderer/` (jsdom, add `// @vitest-environment jsdom`).
  Fixtures are in `test/fixtures/`. `test/docs/` tests the documentation check and runs it on the
  repository.
- One file: `npx vitest run test/main/DockerService.test.ts`. List each test by name with
  `--reporter=verbose`. `npm test` logs only list failing files.
- `npm run typecheck` checks both tsconfig projects. ESLint isn't configured.
- End-to-end: `npm run test:e2e` (Playwright, builds first). It is not part of `spec verify`.
- A live check against a real system (Docker daemon, cluster): compile the main process with
  `npx tsc -p tsconfig.node.json` and require `dist/main/services/<Service>.js` from a scratch
  script.

## Correctness hazards to check in review

- An optional setting dropped by `ConfigService.load()` (see P-06).
- Refresh loops: overlapping polls, stale responses after a selection changed, intervals not
  cleared on unmount.
- Project-specific names creeping into `src/` (P-01).
- Shell injection through labels, names or titles (P-04).
- Windows paths and line endings (`\r\n` in CLI output, `C:\` paths in labels).
