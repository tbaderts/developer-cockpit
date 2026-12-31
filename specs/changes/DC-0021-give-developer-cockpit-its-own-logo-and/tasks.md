# Tasks — DC-0021: Give Developer Cockpit its own logo and banner

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes.

## Tasks

- [x] **T-1** Add the logo files, link preview and icon source and replace the banner, with the checks on them written first (AC-2, AC-3, AC-4, AC-7)
  - files: test/docs/brand.test.ts, test/main/noProjectSpecifics.test.ts, spec/images/banner.svg, logo-dark.svg, logo-light.svg, link-preview.svg, icon.svg
  - verify: `npx vitest run test/docs/brand.test.ts test/main/noProjectSpecifics.test.ts` passes
- [x] **T-2** Give the README's banner its new alternative text, test first (AC-1)
  - files: README.md, test/docs/brand.test.ts
  - verify: `npx vitest run test/docs/brand.test.ts` passes and `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-3** Add the PNG icon and name it in the electron-builder configuration, test first (AC-5)
  - files: src/renderer/public/icon.png, electron-builder.yml, test/main/packaging.test.ts
  - verify: `npx vitest run test/main/packaging.test.ts` passes
- [x] **T-4** Give the main window the icon, tests first (AC-6)
  - files: src/main/windowIcon.ts, src/main/index.ts, test/main/windowIcon.test.ts
  - verify: `npx vitest run test/main/windowIcon.test.ts` passes, and a build into a temporary folder holds `icon.png`
- [x] **T-5** Update the documents that describe the images and the packaging (AC-1)
  - files: spec/README.md, spec/02-architecture.md, scripts/docs-check/README.md
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0
- [x] **T-6** Run the policy check
  - verify: `node specs/tools/spec.mjs check` exits 0

## Notes

- The check of AC-7 moved from `brand.test.ts` to `noProjectSpecifics.test.ts` (see design.md, Alternatives & Decisions).
