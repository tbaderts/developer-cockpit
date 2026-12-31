# Design — DC-0022: Show the logo inside the app

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **Sidebar:** `src/renderer/components/layout/Sidebar.tsx`. The header is 48 pixels high; the sidebar is 224 wide, or 56 when collapsed. It holds
  the text "Dev Cockpit" (not when collapsed) and one button that changes its title and its arrow.
- **Loading screen:** the `!loaded` branch of `src/renderer/App.tsx`.
- **About box:** the Help menu's item in `src/main/menu.ts`, `dialog.showMessageBox` without an icon. It loads `dialog` with `require` in the handler.
- **Icon:** `windowIconPath(isDev, mainDir)` (DC-0021) finds `icon.png`, which `spec/images/icon.svg` is the source of. The mark is 59 % of the tile.
- **Colours:** Tailwind reads the themes' `--color-*` (`globals.css`). `themeClasses.test.ts` allows no fixed palette colour in the renderer;
  `themeColors.test.ts` checks contrast per theme.

## Approach

**1. The logo component.** New `src/renderer/components/Logo.tsx`:

| Export | Shows | Accessible name |
|---|---|---|
| `LogoMark` | The gauge: the four paths in a 64 × 64 box | none (`aria-hidden`); its button or neighbour has the name |
| `Logo` | The gauge and the name, in the 388 × 64 box of `logo-dark.svg` | `role="img"`, "Developer Cockpit" |

Both take `className` for their size. White parts of the drawing use `stroke-foreground` and `fill-foreground`, blue parts `stroke-link` and
`fill-link`, so they follow `data-theme` without code. The outlines are copied from `logo-dark.svg`.

**2. The sidebar.** Expanded, the header holds `Logo`, 28 pixels high (170 wide), and the button with the arrow as today. Collapsed, the same button is
centred and holds `LogoMark` at 28 pixels and the arrow. CSS shows one of the two: the arrow on `group-hover` and `group-focus-visible`, otherwise the
mark. It stays one `<button>` element, so keyboard focus survives the toggle. Its title stays "Collapse sidebar" or "Expand sidebar".

**3. The loading screen.** `Logo` at 40 pixels replaces the text; "Loading..." stays.

**4. The About box.** `menu.ts` imports `dialog` and `nativeImage` and passes
`icon: nativeImage.createFromPath(windowIconPath(isDev, __dirname)).resize({ width: 64, height: 64 })`. `isDev` is `process.env.DEV_SERVER === 'true'`,
as in `index.ts`; both files compile into `dist/main`.

**5. The app icon.** In `icon.svg` the mark's group becomes `translate(64 71) scale(14)`: 770 of 1024 pixels wide (75 %), centred. `icon.png` is rendered
from it again at 1024 × 1024.

## Contract Changes

None — no IPC method, setting or `cockpit.yaml` key changes.

## Data & Persistence

None — nothing is stored.

## Events & Messaging

None — nothing is published.

## Domain, State & Orchestration

None — the collapsed state of the sidebar works as before.

## Alternatives & Decisions

- **D1 — Inline SVG in a component.** Rejected: `logo-dark.svg` and `logo-light.svg` as images, which cannot follow six themes.
- **D2 — `link` as the accent,** not `primary`: `link` is the readable one (in Matador, `primary` is a dark red made for fills).
- **D3 — The outlines are copied, and a test compares them** with the logo files, as in DC-0021.
- **D4 — The About box gets a small image.** Electron takes a path too, but how a 1024-pixel file is scaled then depends on the platform.
- **D5 — `dialog` is imported at the top** like the other Electron modules, so that the handler can be tested.
- No new dependency.

## Risks & Mitigations

- **The arrow is not visible in the collapsed sidebar until it is hovered or focused.** The title says what the button does, and the views' icons
  below work as before.
- **Touch screens have no hover.** The mark is the button, so a tap expands the sidebar.
- **Contrast in a theme added later:** the test runs over `THEMES`.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | renderer (jsdom) | `test/renderer/Sidebar.test.tsx`#"the expanded sidebar is headed by the logo" | One image "Developer Cockpit"; no text "Dev Cockpit"; the button collapses |
| AC-2 | renderer (jsdom) | `Sidebar.test.tsx`#"the collapsed sidebar shows the mark as its expand button" | One button in the header, by name, holding the mark's paths; a click expands; it is the same native button, which keeps focus and so takes Enter and Space |
| AC-3 | renderer (jsdom) | `test/renderer/AppLoading.test.tsx`#"shows the logo while the settings load" | `App` with `loaded: false`: the image and "Loading..." |
| AC-4 | unit | `test/renderer/themeColors.test.ts`#"logo contrast (<theme>)"; `test/renderer/Logo.test.tsx`#"takes its colours from the theme" | `foreground` and `link` at least 3 on `sidebar` and `background`, for each of `THEMES`; every path uses those two classes and no colour value |
| AC-5 | unit | `test/main/menu.test.ts`#"the About box shows the app icon" | The click passes an image made from the icon's path, in both runs; `windowIcon.test.ts` proves that the paths exist |
| AC-6 | repository check | `test/docs/brand.test.ts`#"the mark is the same drawing everywhere", #"the app's lettering is the logo's" | The four paths and both words in `Logo.tsx` equal those in the logo files |
| AC-7 | unit | `brand.test.ts`#"the mark fills the app icon"; `packaging.test.ts` (existing) | Width from the group's scale at least 70 %, all edges inside the tile; PNG size |

The PNG is compared with `icon.svg` by eye once, and the sidebar is looked at once in a real browser, in more than one theme.

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | The logo names only the cockpit; the scans of `src/` cover it |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view of an external system changes |
| P-03 | The renderer reaches the system only through preload IPC | comply | The component is static; the icon file is read by the main process |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command is run |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No handler changes |
| P-06 | Settings and contracts evolve compatibly | n/a | No setting or contract changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | See Test Strategy; each test fails first |
| P-08 | Simplicity and dependencies | comply | One component, no dependency |
| P-09 | Documentation follows behaviour | comply | See Knowledge Base Updates |

## Knowledge Base Updates

- `spec/02-architecture.md`, Window layout: the logo in the sidebar, and the mark as the expand button.
- `spec/images/view-dashboard.svg`, `view-spec-tickets.svg`, `view-knowledge-base.svg`: the sketches' sidebar header shows the mark and
  "Developer Cockpit".
