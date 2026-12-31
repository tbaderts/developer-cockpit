# Tasks — DC-0022: Show the logo inside the app

> **Stage 3 of 3 — the executable plan.** The implement stage works top to bottom and ticks each
> box only when its `verify:` check passes.

## Tasks

- [x] **T-1** Add the logo component with theme colours, tests first (AC-4, AC-6)
  - files: src/renderer/components/Logo.tsx, test/renderer/Logo.test.tsx, test/renderer/themeColors.test.ts, test/docs/brand.test.ts
  - verify: `npx vitest run test/renderer/Logo.test.tsx test/renderer/themeColors.test.ts test/docs/brand.test.ts test/renderer/themeClasses.test.ts` passes
- [x] **T-2** Head the sidebar with the logo, and show the mark as the expand button, tests first (AC-1, AC-2)
  - files: src/renderer/components/layout/Sidebar.tsx, test/renderer/Sidebar.test.tsx
  - verify: `npx vitest run test/renderer/Sidebar.test.tsx` passes
- [x] **T-3** Show the logo on the loading screen, test first (AC-3)
  - files: src/renderer/App.tsx, test/renderer/AppLoading.test.tsx
  - verify: `npx vitest run test/renderer/AppLoading.test.tsx` passes
- [x] **T-4** Show the app icon in the About box, test first (AC-5)
  - files: src/main/menu.ts, test/main/menu.test.ts
  - verify: `npx vitest run test/main/menu.test.ts test/main/windowIcon.test.ts` passes
- [x] **T-5** Enlarge the mark in the app icon and render the PNG again, test first (AC-7)
  - files: spec/images/icon.svg, src/renderer/public/icon.png, test/docs/brand.test.ts
  - verify: `npx vitest run test/docs/brand.test.ts test/main/packaging.test.ts` passes, and the PNG looks like the SVG
- [x] **T-6** Update the window layout page and the three sketches, and look at the sidebar in a browser (AC-1, AC-2)
  - files: spec/02-architecture.md, spec/images/view-dashboard.svg, view-spec-tickets.svg, view-knowledge-base.svg
  - verify: `node scripts/docs-check/docs-check.mjs` exits 0, `grep -rn "Dev Cockpit" src spec README.md` finds nothing, and `npm run typecheck` passes
- [x] **T-7** Run the policy check
  - verify: `node specs/tools/spec.mjs check` exits 0

## Notes

None.
