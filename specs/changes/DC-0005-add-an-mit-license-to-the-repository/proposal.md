# Proposal — DC-0005: Add an MIT license to the repository

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The ticket Goal asks for licensing information in the oms, knowledge-server and developer-cockpit
repositories, using a very open, permissive licence such as MIT. Today developer-cockpit has none:

- there is no `LICENSE` file at the root;
- `package.json` has no `license` field (`npm` reports it as unlicensed);
- the README does not say under which terms the code may be used;
- `electron-builder.yml` sets no `copyright`, so the installer and the app's file properties carry
  none.

Without a licence the code is "all rights reserved" by default. Nobody can legally reuse, fork or
contribute to it, even though the repository is public on GitHub, and GitHub shows no licence in the
sidebar. With MIT, anyone may use, copy, modify and distribute the code, provided the copyright
notice stays in copies.

This ticket covers the developer-cockpit repository only; oms and knowledge-server have their own
workflows and get their own tickets there.

## What Changes

- A `LICENSE` file at the repository root with the standard MIT License text (as published by the
  Open Source Initiative), with the copyright line `Copyright (c) 2026 Toni Badertscher`.
- `package.json` declares `"license": "MIT"` (an SPDX identifier, which npm and GitHub read).
- `electron-builder.yml` sets `copyright: Copyright (c) 2026 Toni Badertscher`, so installers and
  the Windows executable's properties carry the notice.
- README.md gets a `## License` section that names the MIT License and links `LICENSE`, and an MIT
  badge next to the existing badges.
- The documentation check requires the `## License` section and the `LICENSE` file, so they cannot
  silently disappear.

No behaviour, IPC, settings or data change.

## Scope

### In scope

- The licence file, the `package.json` field, the installer copyright, the README section and
  badge, and the documentation-check rule for this repository.

### Out of scope

- Licences for the oms and knowledge-server repositories (their own tickets in those repositories,
  under the same terms).
- Licence headers in individual source files (MIT does not need them; the root `LICENSE` covers the
  repository).
- A third-party notices file for the dependencies bundled into the packaged app (`node_modules` in
  the installer), and licence-compliance scanning of dependencies. Worth a follow-up if the app is
  distributed as an installer.
- A contribution policy (CONTRIBUTING, DCO or CLA).
- The application id `com.oms.developer-cockpit` (DC-0006).

## Acceptance Criteria

- **AC-1** — Given the repository, when the root `LICENSE` file is read, then its text equals the
  standard MIT License text with `Copyright (c) 2026 Toni Badertscher` as the copyright line, apart
  from line endings and trailing whitespace.
- **AC-2** — Given `package.json`, when it is parsed, then its `license` field is exactly `MIT`.
- **AC-3** — Given `electron-builder.yml`, when it is parsed, then its `copyright` field is
  `Copyright (c) 2026 Toni Badertscher`, the same holder and year as `LICENSE`.
- **AC-4** — Given README.md, when the documentation check runs on the repository, then it finds a
  `## License` section that links to `LICENSE`, and exits 0.
- **AC-5** — Given a fixture repository whose README has no `## License` section, or which has no
  `LICENSE` file, when the documentation check runs, then it reports a finding naming the missing
  section or file and exits 1.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none; anyone using the code gains the right to under MIT terms |
| Knowledge base | README.md (new License section and badge), `scripts/docs-check/README.md` (rule table), `spec/README.md` unaffected |

## Open Questions

- [resolved] Which licence? → MIT, as the Goal asks ("a very open, permissive license such as
  MIT").
- [resolved] Who is the copyright holder, and which year? → assumption: Toni Badertscher (the
  ticket owner and the only commit author in the history), year 2026. Easy to change before
  release; say so at approval if it should be an organisation or a year range.
- [resolved] Do oms and knowledge-server belong in this ticket? → No: each repository has its own
  spec workflow, so each gets its own ticket with the same licence and holder.
- [deferred] Third-party notices for bundled dependencies in the installer → safe to defer: MIT
  for this repository's own code does not depend on it, and nothing is distributed as an installer
  yet.
