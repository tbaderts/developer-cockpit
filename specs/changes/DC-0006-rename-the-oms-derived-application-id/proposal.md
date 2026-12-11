# Proposal — DC-0006: Rename the OMS-derived application id

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

`electron-builder.yml` still sets `appId: com.oms.developer-cockpit`, a leftover from when the
cockpit lived in the OMS repository. The cockpit is now project-neutral (P-01), and DC-0004 removed
the other OMS leftovers from the documentation. The id is visible to users and to Windows: it is
the AppUserModelID on the Start-menu and desktop shortcuts, which groups the taskbar buttons.

The id is more than a label. With no `nsis.guid` set, electron-builder derives the installer's GUID
from the app id: a UUID v5 of the id in electron-builder's namespace,
`e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a` for the current id. That GUID is the key of the uninstall
entry in the registry, and it is how a new installer finds and replaces an existing install.
Renaming the id without care would make the next installer a different app: a second entry in
"Installed apps", a second installation folder, and an old copy left behind.

The cockpit's settings are not tied to the id:

- `ConfigService`, `ApiHistoryService`, `KeyStore` and `AiUsageTracker` use
  `~/.developer-cockpit/` (or `COCKPIT_CONFIG_DIR`);
- Electron's `userData` folder, which holds renderer storage such as session drafts, is named after
  the package's product name, not the app id.

The Goal asks to "handle what the change affects for installed copies (where settings live,
upgrades over an existing install)". Today that is the upgrade path; where settings live does not
change.

## What Changes

- `electron-builder.yml`: `appId` becomes `io.github.tbaderts.developer-cockpit`, a reverse-DNS id
  under the GitHub Pages domain of the repository owner, with no project name in it.
- `electron-builder.yml`: `nsis.guid` is pinned to `e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a`, the GUID
  the old id produced. An installer built after the rename still upgrades an existing install in
  place (same uninstall entry and folder), instead of installing beside it.
- The installer writes the new AppUserModelID to the shortcuts it creates. After an upgrade, the
  taskbar groups the app under the new id; a taskbar pin made with the old id may need re-pinning
  once (Windows behaviour, documented).
- The project-neutrality guard (`test/main/noProjectSpecifics.test.ts`) also scans the packaging
  files (`electron-builder.yml`, `package.json`), so an OMS name cannot come back there.
- `spec/02-architecture.md` notes the app id, the pinned installer GUID and why it is pinned.

## Scope

### In scope

- The app id, the pinned NSIS GUID, the extended neutrality guard, and the documentation of both.

### Out of scope

- Building and running a real installer upgrade. The repository has no `build/icon.ico`, which the
  Windows target references, and no release has been published (no tags). The upgrade behaviour is
  proven from electron-builder's own GUID derivation, not by installing.
- Code signing, auto-update and a macOS or Linux target.
- Moving settings: they don't depend on the id, so there is nothing to migrate.
- The missing `build/icon.ico` (worth a follow-up before the first packaged release).

## Acceptance Criteria

- **AC-1** — Given `electron-builder.yml`, when it is parsed, then `appId` is
  `io.github.tbaderts.developer-cockpit`, and neither the file nor `package.json` contains "oms" as
  a word or name prefix (the pattern of `noProjectSpecifics.test.ts`).
- **AC-2** — Given `electron-builder.yml`, when it is parsed, then `nsis.guid` equals
  electron-builder's derived GUID for the old id `com.oms.developer-cockpit` (computed in the test
  with electron-builder's own UUID v5 and namespace), and differs from the GUID the new id would
  derive, so an installer built now targets the existing install's uninstall entry.
- **AC-3** — Given the packaging configuration, when it is read, then `productName` is still
  `Developer Cockpit` and `package.json` `name` is still `developer-cockpit`, so Electron's
  `userData` folder is unchanged; and no file under `src/` reads the app id, so
  `~/.developer-cockpit/` stays the settings folder.
- **AC-4** — Given a packaging file that names the OMS (for example `appId: com.oms.x`), when the
  neutrality guard runs, then it reports the file and line.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none; settings stay in `~/.developer-cockpit/` and `userData` keeps its name |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | users of an installed build: an upgrade keeps working; a taskbar pin may need re-pinning once |
| Knowledge base | `spec/02-architecture.md` (Build, test and package) |

## Open Questions

- [resolved] Which new id? → assumption: `io.github.tbaderts.developer-cockpit`. It is reverse DNS
  under the repository owner's GitHub Pages domain, which the owner controls, and has no project
  name in it. Say at approval if you prefer another, for example your own domain; it's a one-line
  change before the first release.
- [resolved] Keep upgrades working, or start fresh? → assumption: keep them working by pinning
  `nsis.guid` to the old GUID. It costs one line, the GUID is opaque (no "oms" visible), and it
  avoids two side-by-side installs if anyone has installed a build. Starting fresh instead would
  mean dropping `nsis.guid`.
- [resolved] Do settings move? → No: nothing reads the app id. Settings live in
  `~/.developer-cockpit/`, and `userData` is named after the product name.
- [deferred] A real install/upgrade test on Windows → no installer can be built today (missing
  icon) and none has been released. The GUID derivation test proves the upgrade key.
