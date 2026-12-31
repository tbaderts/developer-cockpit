# Design — DC-0021: Give Developer Cockpit its own logo and banner

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **README:** its first image is `spec/images/banner.svg` (1200 × 240). `scripts/docs-check` checks the SVGs that the README and `spec/*.md`
  embed; `test/docs/docsCheck.test.ts` runs it on the repository.
- **Window:** `createWindow()` in `src/main/index.ts` gives `BrowserWindow` no icon. In a development run (`DEV_SERVER=true`) the page comes from
  Vite and the main process runs from `dist/main`. A packaged app holds `dist/**`, where Vite has copied `src/renderer/public/` to `dist/renderer/`.
- **Installers:** `electron-builder.yml` sets `win.icon: build/icon.ico`. There is no `build/` folder. electron-builder reads
  `icon` of the platform, then the top-level `icon`, and converts a PNG to the format each platform needs.
- **Drafts:** the drawings in `drafts/` are the source of every file below.

## Approach

**1. One drawing.** The gauge, in a 64 × 64 box, is the same four paths in every file: the white arc, the accent arc, the chevron and the cursor.
Only position, scale and colour differ.

| File | Content | Colours |
|---|---|---|
| `spec/images/banner.svg` (replaced) | Logo, name, one line on what the app is, main areas; 1200 × 240 | `#eef2f9` and `#4d8dff` on `#0b1120` |
| `spec/images/logo-dark.svg` | Logo and name, for dark backgrounds | `#eef2f9`, `#4d8dff` |
| `spec/images/logo-light.svg` | Logo and name, for light backgrounds | `#0b1220`, `#2159d6` |
| `spec/images/link-preview.svg` | Logo, name, tagline; 1280 × 640 | as the banner |
| `spec/images/icon.svg` | Logo on a rounded square; 1024 × 1024 | as the banner |
| `src/renderer/public/icon.png` | `icon.svg` rendered at 1024 × 1024 | as the banner |

The name is outlines of B612. The other text of the banner stays text, as in the diagrams; the link preview has outlines only, since it is exported.

**2. README.** The image tag stays, with the new file and the alternative text "Developer Cockpit: a desktop workbench for spec-driven development".

**3. The window icon.** A new `src/main/windowIcon.ts` holds one pure function, and `createWindow()` passes its result as `icon`:

```ts
/** The app icon: in a development run from the sources, otherwise from the build (Vite copies public/ there). */
export function windowIconPath(isDev: boolean, mainDir: string): string {
  return isDev
    ? path.join(mainDir, '../../src/renderer/public/icon.png')
    : path.join(mainDir, '../renderer/icon.png');
}
```

**4. Installers.** `electron-builder.yml` loses `win.icon` and gets a top-level `icon: src/renderer/public/icon.png`, for every platform.

## Contract Changes

None — no IPC method, setting or `cockpit.yaml` key changes.

## Data & Persistence

None — nothing is stored.

## Events & Messaging

None — nothing is published.

## Domain, State & Orchestration

None — no behaviour changes. Electron shows its default icon when the file cannot be read.

## Alternatives & Decisions

- **D1 — One PNG for the window and the installers,** in Vite's public folder, because that is the only folder both runs can read and the package
  contains. Rejected: `build/icon.ico`, which is not packaged, so the window would need a second copy, and which only Windows uses.
- **D2 — The PNG is committed.** Electron cannot show an SVG as window icon. Rejected: rendering it in the build, which needs a new dependency (P-08).
- **D3 — The drawing is repeated in five SVG files, and a test compares them.** Rejected: a generator script, for something that hardly changes.
- **D4 — The top-level `icon`,** not one per platform: a build on Linux or macOS then shows it as well.
- **D5 — No favicon.** The app's page is never shown in a browser tab.
- No new dependency.
- **Changed during implementation:** the test of AC-7 stands in `noProjectSpecifics.test.ts`, not in `brand.test.ts`, because the pattern lives there
  and that guard flags a copy of it in any other test.

## Risks & Mitigations

- **The PNG and `icon.svg` drift apart.** The test checks the PNG's size only; the picture is compared by eye once. Accepted.
- **Windows keeps old icons in its cache** for a while after an upgrade. Nothing depends on it.
- **The installers are not built here.** They need Windows. The test checks the configured file, and electron-builder's lookup was read in its source.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | repository check | `test/docs/brand.test.ts`#"the README opens with the banner"; `docsCheck.test.ts`#"the repository passes docs-check" | First image, alternative text; the documentation check has no finding |
| AC-2 | repository check | `brand.test.ts`#"the name is the same outlines everywhere" | After removing position and scale, the letters' paths are equal in the four files; no `<text>` holds "Developer" or "Cockpit" on its own as the name |
| AC-3 | repository check | `brand.test.ts`#"every logo file is titled and self-contained" | `<title>` holds the name; no `<image>`, `<script>`, `@font-face`, `@import`, `url(` or outside `href` |
| AC-4 | repository check | `brand.test.ts`#"the link preview is 1280 × 640" | `width`, `height` and `viewBox` |
| AC-5 | unit | `test/main/packaging.test.ts`#"the configured icons exist and are large enough" | Every `icon` in `electron-builder.yml` exists; a PNG's header says at least 512 × 512, an `.ico` holds 256 × 256 |
| AC-6 | unit | `test/main/windowIcon.test.ts`#"finds the icon in a development run", #"finds the icon in a packaged app", #"the main window gets the icon" | The development path exists; the packaged path is where Vite puts the public file; `index.ts` passes it to `BrowserWindow` |
| AC-7 | repository check | `test/main/noProjectSpecifics.test.ts`#"the logo files carry no project-specific names" | The project-name pattern finds nothing in the new files |
| D3 | repository check | `brand.test.ts`#"the mark is the same drawing everywhere" | The four paths, in all five SVG files |

During implementation, a build into a temporary folder shows that `renderer/icon.png` is in it. `dist/` is left alone.

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | The files name only the cockpit; AC-7 |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view changes |
| P-03 | The renderer reaches the system only through preload IPC | n/a | The renderer does not change; the icon is read by the main process |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command is run |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No handler changes |
| P-06 | Settings and contracts evolve compatibly | n/a | No setting or contract changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | See Test Strategy; each test fails first |
| P-08 | Simplicity and dependencies | comply | One small function, one configuration line, no dependency |
| P-09 | Documentation follows behaviour | comply | See Knowledge Base Updates |

## Knowledge Base Updates

- `spec/README.md`: names the logo files next to the diagrams.
- `spec/02-architecture.md`, Build, test and packaging: where the icon comes from.
- `scripts/docs-check/README.md`: the rules for diagrams do not cover the logo files (dark background, outlined name).
