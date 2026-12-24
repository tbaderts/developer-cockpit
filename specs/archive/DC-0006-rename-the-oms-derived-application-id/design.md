# Design — DC-0006: Rename the OMS-derived application id

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **`electron-builder.yml`** sets these keys:
  - `appId: com.oms.developer-cockpit`;
  - `productName: Developer Cockpit`;
  - `copyright` (added in DC-0005);
  - `directories` (output `release`, buildResources `build`);
  - `files`;
  - `win.target: nsis` with `icon: build/icon.ico`;
  - `nsis` options (`oneClick: false`, `allowToChangeInstallationDirectory: true`).

  There is no `nsis.guid`.
- **electron-builder 25** (`node_modules/app-builder-lib/out/targets/nsis/NsisTarget.js:147`)
  computes the installer GUID as
  `options.guid || UUID.v5(appInfo.id, ELECTRON_BUILDER_NS_UUID)`, where the namespace is
  `50e065bc-3134-11e6-9bab-38c9862bdaf3` (line 29). That GUID is the uninstall registry key
  (`APP_GUID`, `UNINSTALL_REGISTRY_KEY`), which a later installer uses to find and replace the
  install. `appInfo.id` (`APP_ID`) is also written as the AppUserModelID of the shortcuts
  (`templates/nsis/include/installer.nsh:180-220`) and removed on uninstall
  (`uninstaller.nsh:173`).
- **The GUIDs**, both computed with `builder-util-runtime`'s `UUID.v5`:
  - `com.oms.developer-cockpit` gives `e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a`;
  - `io.github.tbaderts.developer-cockpit` gives `1217372d-5214-5db1-ab5d-54b0a326270b`.

  `builder-util-runtime` is installed as a dependency of the `electron-builder` devDependency.
- **Settings** do not depend on the id:
  - `ConfigService.ts:109` and `ApiHistoryService.ts:16` default to `~/.developer-cockpit`, and
    `KeyStore` and `AiUsageTracker` take the same `configDir`;
  - no file under `src/` calls `app.setAppUserModelId` or reads the app id (grep for `appId`,
    `AppUserModel` and `app.name` finds nothing);
  - Electron names the `userData` folder after the package's product name or name, not the app id.
- **The closest existing example** is `test/main/noProjectSpecifics.test.ts` (SPEC-0076). It scans
  `src/` line by line with the `PROJECT_NAME` and `PROJECT_IDENT` patterns and reports
  `file:line: text`.
- **`spec/02-architecture.md`**, "Build, test and package", has the `npm run package` row: "Build,
  then installers with electron-builder (`electron-builder.yml`, NSIS on Windows) into `release/`."

## Approach

1. **`electron-builder.yml`**:
   - `appId: io.github.tbaderts.developer-cockpit`;
   - under `nsis`, add `guid: e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a` with a comment: "Pinned to the
     GUID of the previous app id, so installers upgrade existing installs in place."
2. **Neutrality guard** (`test/main/noProjectSpecifics.test.ts`):
   - factor the per-line scan into `hitsIn(label, text): string[]`, returning
     `"<label>:<line>: <text>"` per matching line, and use it for `src/`;
   - add `the packaging files carry no project-specific names`, which runs `hitsIn` over
     `electron-builder.yml` and `package.json` at the repository root and expects no hits;
   - add `hitsIn reports the file and line of an OMS name`: given `"productName: X\nappId: com.oms.x\n"`,
     it returns `["electron-builder.yml:2: appId: com.oms.x"]`.
3. **Packaging test** (new file `test/main/packaging.test.ts`) parses `electron-builder.yml` with
   `yaml` and `package.json` with `JSON.parse`, and uses
   `UUID.v5(name, UUID.parse('50e065bc-3134-11e6-9bab-38c9862bdaf3'))` from `builder-util-runtime`
   to check the GUID. The ACs are mapped under Test Strategy.
4. **Docs**: in `spec/02-architecture.md`, extend the `npm run package` row: app id
   `io.github.tbaderts.developer-cockpit`, `nsis.guid` pinned to the previous id's GUID so an
   upgrade replaces an existing install, and settings stay in `~/.developer-cockpit/`.

| What Changes (proposal) | Where |
|---|---|
| New `appId` | `electron-builder.yml` |
| Pinned `nsis.guid` | `electron-builder.yml` |
| New AUMID on shortcuts, re-pin note | `spec/02-architecture.md` |
| Guard scans packaging files | `test/main/noProjectSpecifics.test.ts` |
| Docs | `spec/02-architecture.md` |

## Contract Changes

None. No IPC, settings or `cockpit.yaml` change.

## Data & Persistence

None. Settings stay in `~/.developer-cockpit/`, and `userData` keeps its name (AC-3).

## Events & Messaging

None. No events are involved.

## Domain, State & Orchestration

None. No runtime behaviour changes.

## Alternatives & Decisions

- **Decision: the new id is `io.github.tbaderts.developer-cockpit`.** This was the proposal's
  assumption, and it was approved. The alternatives were `com.developer-cockpit.app` (a domain
  nobody owns) and a personal domain (none was named).
- **Decision: pin `nsis.guid` to the old id's GUID.** The alternative was a new GUID, which would
  install side by side with an existing install. The pin was the proposal's assumption, and the
  approval accepted it.
- **Decision: test the GUID with electron-builder's own `builder-util-runtime` `UUID.v5`, rather
  than a re-implementation.** That way the test proves the value electron-builder would actually
  compute. `builder-util-runtime` is already installed through `electron-builder`, so nothing is
  added to `package.json` (P-08). If a future electron-builder changes its namespace, the test
  fails and shows the change.
- **Decision: extend the existing neutrality guard rather than add a new one.** One pattern, one
  place.

## Risks & Mitigations

- **A future electron-builder changes the namespace or derivation, so the pin no longer matches
  older installs.** The pin is a literal GUID, so electron-builder stops deriving anything. The test
  still shows that the literal equals the old derivation under the namespace recorded here.
- **The taskbar pin from an old install shows a duplicate or broken icon after the upgrade,
  because the AUMID changed.** This is Windows behaviour. It is documented in
  `spec/02-architecture.md` (re-pin once), and nobody has a release installed (no tags).
- **`builder-util-runtime` is not hoisted in some install.** The test's import would fail loudly,
  not silently.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit | `test/main/packaging.test.ts#the app id is project-neutral` | `appId === 'io.github.tbaderts.developer-cockpit'`. The guard test below covers "no OMS name in the packaging files". |
| AC-1 | unit | `test/main/noProjectSpecifics.test.ts#the packaging files carry no project-specific names` | `hitsIn` over `electron-builder.yml` and `package.json` returns `[]`. |
| AC-2 | unit | `test/main/packaging.test.ts#the installer GUID is pinned to the previous app id's GUID` | `nsis.guid === UUID.v5('com.oms.developer-cockpit', NS)` (equals `e8cfb4a6-…`) and `!== UUID.v5(appId, NS)`. |
| AC-3 | unit | `test/main/packaging.test.ts#settings locations do not depend on the app id` | `productName === 'Developer Cockpit'`, `package.json name === 'developer-cockpit'`, and no `.ts/.tsx` file under `src/` contains `appId`, `setAppUserModelId` or the app id string. |
| AC-4 | unit | `test/main/noProjectSpecifics.test.ts#hitsIn reports the file and line of an OMS name` | `hitsIn('electron-builder.yml', 'productName: X\nappId: com.oms.x\n')` equals `['electron-builder.yml:2: appId: com.oms.x']`. |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | This ticket removes the last OMS name from the packaging files, and the guard now covers them. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view change. |
| P-03 | The renderer reaches the system only through preload IPC | n/a | No renderer change. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command execution. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | comply | Settings locations are unchanged (AC-3). The pinned installer GUID keeps existing installs upgradable, which is the packaging equivalent of a compatible change. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Every AC maps to a test above, written red before `electron-builder.yml` changes. |
| P-08 | Simplicity and dependencies | comply | No new dependency: `builder-util-runtime` and `yaml` are already installed. Adds one config key (`nsis.guid`). |
| P-09 | Documentation follows behaviour | comply | `spec/02-architecture.md` documents the app id, the pinned GUID and the re-pin note. |

## Knowledge Base Updates

- `spec/02-architecture.md` (Build, test and package): the app id, the pinned installer GUID and
  why, and that settings do not depend on either.
