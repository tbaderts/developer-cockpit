# Verification — DC-0006: Rename the OMS-derived application id

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

Both test files ran in the latest `spec verify` and passed (`evidence/developer-cockpit-2.log`):

- `✓ test/main/noProjectSpecifics.test.ts (4 tests)` at line 754;
- `✓ test/main/packaging.test.ts (3 tests)` at line 756.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | `appId` is `io.github.tbaderts.developer-cockpit`; no OMS name in the packaging files | `packaging.test.ts#the app id is project-neutral`; `noProjectSpecifics.test.ts#the packaging files carry no project-specific names`, which was red on `electron-builder.yml:1` before T-3. | PASS |
| AC-2 | `nsis.guid` is electron-builder's GUID for the old id, and not the new id's | `packaging.test.ts#the installer GUID is pinned to the previous app id's GUID`. It uses `builder-util-runtime` `UUID.v5` with the namespace from `app-builder-lib` `NsisTarget.js:29`, giving `e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a`. | PASS |
| AC-3 | `productName` and package `name` unchanged; nothing in `src/` reads the app id | `packaging.test.ts#settings locations do not depend on the app id` | PASS |
| AC-4 | The guard reports file and line for an OMS name in a packaging file | `noProjectSpecifics.test.ts#hitsIn reports the file and line of an OMS name` | PASS |

## Goal Assessment

The Goal asks for a project-neutral app id, and for the effects on installed copies to be handled:
where settings live, and upgrades over an existing install.

- **The id is neutral:** `io.github.tbaderts.developer-cockpit`. The neutrality guard now covers
  the packaging files, so an OMS name cannot come back there.
- **Upgrades keep working:** the installer GUID is pinned to the previous id's derived GUID, so an
  installer built now writes the same uninstall entry and replaces an existing install, instead of
  installing beside it.
- **Settings don't move:** they never depended on the id (`~/.developer-cockpit/`). Electron's
  `userData` folder is named from the packaged `package.json` (`productName`, else `name`), which
  here is `developer-cockpit`, so the folder is `%APPDATA%\developer-cockpit`. That is unchanged
  and also independent of the id. This corrects the proposal, which said "product name":
  electron-builder does not copy `productName` from `electron-builder.yml` into the packaged
  `package.json`. In AC-3, the `package.json` `name` assertion is the one that protects `userData`.
- **Taskbar pins:** the one visible effect on installed copies is that the shortcuts get the new
  AppUserModelID, so a taskbar pin from an older build may need re-pinning once.
  `spec/02-architecture.md` documents this.

electron-builder's own schema check (`validateConfiguration` from `app-builder-lib`) accepts the changed
`electron-builder.yml`, including `nsis.guid`.

Not demonstrated: a real install-and-upgrade on Windows. No installer can be built today, because
`build/icon.ico` is missing, and none has been released. The upgrade key is proven from
electron-builder's own derivation instead, as the approved proposal scoped.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | The last OMS name in the packaging files is gone, and the guard now scans `electron-builder.yml` and `package.json`. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No view change. |
| P-03 | The renderer reaches the system only through preload IPC | N/A | No renderer change. |
| P-04 | External commands run without a shell, with validated arguments | N/A | No command execution. |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | PASS | Settings locations unchanged (AC-3); the installer identity is kept compatible through the pinned GUID (AC-2). |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | `packaging.test.ts` and the packaging guard test were red before `electron-builder.yml` changed (T-1, T-2). |
| P-08 | Simplicity and dependencies | PASS | No dependency change. `builder-util-runtime` (9.2.10) is already installed through `electron-builder`, and `yaml` is already a dependency. |
| P-09 | Documentation follows behaviour | PASS | `spec/02-architecture.md` documents the id, the pinned GUID and the re-pin note. The docs check exits 0. |

## Independent Review

The spec-reviewer agent concluded the goal was MET, with all four ACs proven and all policies PASS
or N/A. Checked against `app-builder-lib` 25.1.8:

- `nsis.guid` overrides the derived GUID (`NsisTarget.js:147`);
- the GUID is the install-location key, the uninstall key, the old-uninstaller lookup and the
  single-instance mutex (`multiUser.nsh:8-9`, `installUtil.nsh:155`,
  `allowOnlyOneInstallerInstance.nsh:14`);
- during an upgrade, the old uninstaller removes the old shortcut AUMID itself;
- MSI, macOS, pkg and Flatpak also use `appId`, but none of those targets is configured.

| # | Finding | Resolution |
|---|---|---|
| 1 | minor: the proposal said `userData` is named after the product name; it is the packaged `package.json` `productName`/`name`, i.e. `developer-cockpit` | Corrected under Goal Assessment. The outcome is the same (not tied to the id). |
| 2 | minor, pre-existing: the app never calls `app.setAppUserModelId`, so the process AUMID may differ from the shortcut AUMID (taskbar grouping, notifications) | Not introduced here; listed under Follow-ups. |
| 3 | minor: `packaging.test.ts` imports `builder-util-runtime`, a transitive dependency of `electron-builder` | Kept as designed (Alternatives & Decisions): it is the exact module the build uses, and only one copy is installed. If hoisting ever changes, the import fails loudly. Declaring it would add a dependency (P-08) for no gain today. |
| 4 | gate: verification.md was incomplete | Completed here. |

## Automated Evidence

`evidence/last-run.json`:

- Ran 2026-12-11T12:08:14Z for module `developer-cockpit`, with result `pass`.
- Policy check: PASS.
- `npm run typecheck`: exit 0 after 18 s (`evidence/developer-cockpit-1.log`).
- `npm test`: exit 0 after 111 s (`evidence/developer-cockpit-2.log`). 141 test files passed and 1 was skipped; 925 tests passed and 16 were skipped; the perf suite passed 1 of 1.

## Follow-ups

- `build/icon.ico` is referenced by `electron-builder.yml` but does not exist, so
  `npm run package` cannot build the Windows installer. Add the icon before the first packaged
  release, then do a real install-and-upgrade check.
- Call `app.setAppUserModelId('io.github.tbaderts.developer-cockpit')` at startup, so the running
  process and the shortcuts share one AUMID (taskbar grouping, Windows notifications). This is
  pre-existing; the reviewer flagged it but did not reproduce a problem.

## Verdict

Verdict: GOAL MET
