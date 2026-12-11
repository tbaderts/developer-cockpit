# Design — DC-0005: Add an MIT license to the repository

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- The repository has no `LICENSE` file, and `package.json` has no `license` field. Its top-level
  keys are `name`, `version`, `main`, `scripts`, `dependencies` and `devDependencies`; there is no
  `"private": true`.
- `electron-builder.yml` sets `appId`, `productName`, `directories`, `files`, `win` and `nsis`, but
  no `copyright`. electron-builder writes the `copyright` value into the Windows executable's
  version resource (LegalCopyright).
- README.md (rewritten in DC-0004) has seven `##` sections. The last one is Development workflow.
  It shows four badges at the top: CI, Electron, React and TypeScript.
- The documentation check (`scripts/docs-check/`, from DC-0004) is the closest existing example:
  - `docs-check.config.json` → `readme.sections` lists the required README sections, and the
    `SECTIONS` rule fails on a missing one;
  - the `MISSING` rule reports configured files that do not exist;
  - `test/docs/docsCheck.test.ts` proves each rule on the fixture `test/fixtures/docs-check/valid/`
    and runs the check on the repository;
  - CI runs it in the `docs` job.
- The text used is the standard MIT License as published by the Open Source Initiative and GitHub's
  choosealicense.com (SPDX id `MIT`).

## Approach

1. **`LICENSE`** (repository root): the standard MIT text, with the copyright line
   `Copyright (c) 2026 Toni Badertscher`. It uses LF line endings like the other text files (Git
   normalises them on checkout).
2. **`package.json`**: add `"license": "MIT"` after `"version"`. `package-lock.json` mirrors the
   root package's `license` in `packages[""]`, so update it with `npm install --package-lock-only`.
   No dependency changes.
3. **`electron-builder.yml`**: add `copyright: Copyright (c) 2026 Toni Badertscher` after
   `productName`.
4. **README.md**:
   - add a static badge `https://img.shields.io/badge/License-MIT-green` that links to `LICENSE`,
     after the existing badges;
   - add a last section:
     ```markdown
     ## License

     [MIT](LICENSE) © 2026 Toni Badertscher. You may use, copy, modify and distribute the code,
     provided the copyright notice and the licence text stay in copies.
     ```
5. **Documentation check**:
   - add `"License"` to `readme.sections` in `docs-check.config.json`;
   - add a new optional config key, `readme.sectionLinks: { "License": "LICENSE" }`. For each entry,
     the README section must exist and must contain a link that resolves to that file. A missing
     section is already a `SECTIONS` finding; a section without the link is also a `SECTIONS`
     finding (`the "## License" section does not link LICENSE`). The link itself is checked by
     `LINKS` like any other, so a link to a missing `LICENSE` file fails as `LINKS`.
   - add a new optional config key `required: ["LICENSE"]`: each listed file must exist, otherwise
     a `MISSING` finding (`required file LICENSE does not exist`). This catches a deleted
     `LICENSE` even if the README link were also removed.
   - update the valid fixture (`README.md` gets a `## License` section linking `LICENSE`; add a
     `LICENSE` file), `scripts/docs-check/README.md` (rule table), and the header comment of
     `docs-check.mjs`.

| What Changes (proposal) | Where |
|---|---|
| `LICENSE` with MIT text and copyright line | `LICENSE` |
| `"license": "MIT"` | `package.json`, `package-lock.json` |
| Installer copyright | `electron-builder.yml` |
| README section and badge | `README.md` |
| Check requires section and file | `scripts/docs-check/docs-check.mjs`, `docs-check.config.json`, fixture, `scripts/docs-check/README.md` |

## Contract Changes

None. No IPC, settings or `cockpit.yaml` change.

## Data & Persistence

None. No stored data.

## Events & Messaging

None. No events.

## Domain, State & Orchestration

None. No runtime behaviour changes.

## Alternatives & Decisions

- **Decision: the licence text is the standard MIT text, verbatim.** Alternatives were MIT-0 or a
  modified wording. They were rejected because the Goal asks for MIT, and only the verbatim text is
  recognised by GitHub's licence detection (licensee) and by SPDX tools.
- **Decision: the copyright holder is Toni Badertscher, year 2026.** This is the assumption
  recorded in the proposal, which was approved. It is easy to change later.
- **Decision: the new check rules are config-driven (`readme.sectionLinks`, `required`).** The
  alternative was a hard-coded licence rule, rejected because the existing rules are all driven by
  `docs-check.config.json`, so the same script can serve oms and knowledge-server.
- **Decision: no per-file licence headers.** MIT does not require them, and the root `LICENSE`
  plus the `package.json` field are what tools read.
- **No new dependency or build step** (P-08). `electron-builder.yml` gains one metadata key. The
  test parses it with `yaml`, which is already a dependency.

## Risks & Mitigations

- **The licence text drifts from the standard, for example through an accidental edit.** The test
  compares `LICENSE` with the canonical text kept in the test, so any change to the wording fails.
- **`package-lock.json` gets out of step with `package.json`.** `npm install --package-lock-only`
  regenerates it, and the test reads both files.
- **GitHub does not detect the licence.** It will, because the file name and the text are the
  standard ones. A manual check of the repository sidebar after the push is noted in verification.

## Test Strategy

New tests go in a new file, `test/docs/license.test.ts`. The documentation-check tests go in the
existing `test/docs/docsCheck.test.ts`.

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit (repo) | `test/docs/license.test.ts#LICENSE is the standard MIT text with the project's copyright line` | After normalising CRLF and trailing whitespace, the root `LICENSE` equals the canonical MIT text with `Copyright (c) 2026 Toni Badertscher`. |
| AC-2 | unit (repo) | `test/docs/license.test.ts#package.json and its lock declare MIT` | `JSON.parse(package.json).license === 'MIT'`, and `package-lock.json` `packages[""].license === 'MIT'`. |
| AC-3 | unit (repo) | `test/docs/license.test.ts#the installer carries the same copyright as LICENSE` | `yaml.parse(electron-builder.yml).copyright` equals the copyright line of `LICENSE`. |
| AC-4 | unit (repo) | `test/docs/docsCheck.test.ts#the repository passes docs-check` (existing) plus `test/docs/license.test.ts#the README License section links LICENSE` | The repository check has no errors, and its config requires `License` in `readme.sections`, `sectionLinks.License === 'LICENSE'` and `required` containing `LICENSE`. The README's `## License` section contains `](LICENSE)`. |
| AC-5 | unit | `test/docs/docsCheck.test.ts#SECTIONS and MISSING report a missing License section, link or file` | On a copy of the valid fixture: removing `## License` gives `README.md [SECTIONS]`; a License section without the link gives `README.md [SECTIONS]` with "does not link LICENSE"; deleting `LICENSE` gives `LICENSE [MISSING]` (plus the `LINKS` finding for the dangling link). The CLI exits 1 on the last case. |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | No `src/` change. The holder's name appears only in licence metadata (`LICENSE`, `package.json`, `electron-builder.yml`, README), not in app code. `noProjectSpecifics.test.ts` keeps running. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view change. |
| P-03 | The renderer reaches the system only through preload IPC | n/a | No renderer change. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command execution added. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC change. |
| P-06 | Settings and contracts evolve compatibly | n/a | No settings or contract change. The new docs-check config keys are optional, so older configs keep working. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Every AC maps to a test above. The tests are written red before the files and the check change. |
| P-08 | Simplicity and dependencies | comply | No new dependency. Adds one metadata key and two optional config keys. |
| P-09 | Documentation follows behaviour | comply | The README states the licence, and `scripts/docs-check/README.md` documents the new config keys. |

## Knowledge Base Updates

- `README.md`: the new `## License` section and badge.
- `scripts/docs-check/README.md`: the `required` and `readme.sectionLinks` keys in the rule table.
- `spec/`: no change; nothing there describes licensing.
