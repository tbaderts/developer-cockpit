# Tasks — DC-0005: Add an MIT license to the repository

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes. Keep tasks small (one focused change, about one
> red→green cycle) and in dependency order:
>
> 1. Contracts (oms-contracts) and regeneration
> 2. Migration (new Liquibase changelog)
> 3. Behaviour, one task per AC or slice: write the failing test, implement, make it green
> 4. Wiring: API, messaging, configuration
> 5. Observability (logs, metrics)
> 6. Knowledge base and docs
> 7. Full verification (`spec verify`)
>
> Format, which the gate parses:
>
> ```
> - [ ] **T-1** Imperative summary (AC-1, AC-2)
>   - files: path/one.java, path/two.yaml
>   - verify: `./gradlew test --tests 'org.example.oms…SomeTest'` passes
> ```
>
> Every AC must be covered by at least one task, and every task needs a `verify:` line. Tasks may
> be added during implementation; record why under Notes.

## Tasks

- [x] **T-1** Write the failing licence tests: LICENSE text, package.json and lock field, installer copyright, README License section (AC-1, AC-2, AC-3, AC-4)
  - files: test/docs/license.test.ts
  - verify: `npx vitest run test/docs/license.test.ts` fails because LICENSE, the fields and the section do not exist yet (red)
- [x] **T-2** Write the failing docs-check fixture test for a missing License section, link or file (AC-5)
  - files: test/docs/docsCheck.test.ts, test/fixtures/docs-check/valid/README.md, test/fixtures/docs-check/valid/LICENSE
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "missing License"` fails (red)
- [x] **T-3** Implement `readme.sectionLinks` and `required` in docs-check and require License in the config (AC-4, AC-5)
  - files: scripts/docs-check/docs-check.mjs, scripts/docs-check/docs-check.config.json
  - verify: `npx vitest run test/docs/docsCheck.test.ts -t "missing License|valid fixture|CLI"` passes
- [x] **T-4** Add LICENSE, the package.json and lock field, the installer copyright, and the README section and badge (AC-1, AC-2, AC-3, AC-4)
  - files: LICENSE, package.json, package-lock.json, electron-builder.yml, README.md
  - verify: `npx vitest run test/docs` passes and `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-5** Document the new config keys in the docs-check README (AC-4)
  - files: scripts/docs-check/README.md, scripts/docs-check/docs-check.mjs
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-6** Run spec verify
  - files: specs/changes/DC-0005-add-an-mit-license-to-the-repository/verification.md
  - verify: `node specs/tools/spec.mjs verify DC-0005` exits 0

## Notes

- T-1 and T-2 are deliberately red. The repository test in `docsCheck.test.ts` turns red after T-3 (the config requires License) and green again after T-4.
- Reopened after review: the missing-section fixture test only matched LF line endings and would fail on the Windows CI runners (CRLF checkout). The test now writes the fixture README with CRLF, removes the section with a CRLF-tolerant pattern (proven red with the old one), and asserts exit 1 for every case. The config change was reduced to the three added keys.
