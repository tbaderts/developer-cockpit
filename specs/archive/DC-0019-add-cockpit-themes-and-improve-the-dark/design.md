# Design — DC-0019: Add cockpit themes and improve the dark theme

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- **Colours.** `src/renderer/styles/globals.css` holds the light colours in Tailwind's `@theme` block and
  overrides them in `.dark`. Stage colours (`--stage-*`) sit in `:root` and `.dark`. Tailwind utilities
  such as `bg-card` read the variables at run time, so overriding a variable restyles every view.
- **Applying.** `applyTheme` in `src/renderer/stores/config.ts` puts the class `light` or `dark` on the
  document element when settings load or are saved. For System it reads the desktop's preference once.
- **`dark:` styles.** Tailwind 4 ties `dark:` to `prefers-color-scheme` unless the stylesheet declares its
  own `dark` variant. `globals.css` does not, hence the fault in the proposal.
- **Consumers.** `MermaidDiagram.tsx` and `FilePreview.tsx` each work out light or dark themselves. Five other
  editors pass `vs-dark`: `StepEditor`, `StoryEditor`, `RequestPanel`, `SpecEditor` and `DocumentEditor`.
- **Fixed colours.** About 40 files use palette classes such as `text-red-400`.
- **Examples followed:** `EDITOR_FONT_SIZE` / `editorFontSize()` in `src/shared/types/config.ts` with the hook
  `useEditorFontSize` (DC-0009) for a setting that tolerates a hand-edited value, and
  `test/renderer/stageColors.test.ts` for testing colours from the stylesheet.
- Read: `spec/02-architecture.md` (Themes), `spec/03-views.md` (Settings, diagrams), `spec/04-data-model.md`.

## Approach

```mermaid
flowchart LR
  cfg[general.theme] --> norm[themeSetting] --> store[config store: applyTheme]
  os[desktop light or dark] -->|System only| store
  store -->|class light or dark, data-theme| css[globals.css colours]
  store -->|isDark| hook[useEditorTheme, MermaidDiagram]
  css --> views[views, theme picker samples]
```

**1. Theme list** (`src/shared/types/config.ts`). `THEMES` lists id, label and base (`light` or `dark`) of the
six themes. `themeSetting(value: unknown)` returns a known id or `system`, and `dark` for anything else.

**2. Stylesheet** (`globals.css`).
- `@custom-variant dark (&:where(.dark, .dark *));` ties `dark:` to the cockpit's theme.
- `@theme` declares every colour with the light values. One block per theme, `[data-theme='<id>']`, sets all
  colours. Light has a block too, so that a sample of it is right inside another theme.
- New colours: `info`, `highlight` (categories, such as enums), `link` (accent-coloured text) and
  `warning-foreground`. `primary` is for fills, `link` for text: Matador's cape red is a good button but too
  dark for text.
- Stage colours stay as they are: `:root` for light-based themes, `.dark` for dark-based ones.
- `color-scheme: light` / `dark` on the document element, so that native controls match. The scrollbar thumb
  uses the `input` colour, and `muted-foreground` on hover (its `opacity` has no effect today).

**3. Store** (`stores/config.ts`). `applyTheme` sets the base class and `data-theme`, and keeps the result as
`isDark` in the store. One `matchMedia` listener, added when the store is created, applies the theme again
when the desktop changes and the setting is System. A missing `matchMedia` counts as light.

**4. Consumers.** New hook `useEditorTheme()` returns `vs-dark` or `light`. All six editors use it, and
`MermaidDiagram` reads `isDark`.

**5. Picker** (`SettingsView.tsx`). The Theme select lists `THEMES` and System. A new component `ThemeSwatch`
is a decorative (`aria-hidden`) element with `data-theme` and three samples: `bg-background`, `bg-card` and
`bg-primary`. The colours therefore exist only in the stylesheet.

**6. Status colours in the views.**

| Today | Becomes |
|---|---|
| green, emerald | `success` |
| red | `destructive` |
| amber, yellow, orange | `warning` |
| sky, blue, cyan | `info` |
| purple | `highlight` |
| gray (dots and badges) | `muted-foreground` |

- A pair such as `text-red-600 dark:text-red-400` becomes `text-destructive`. Notice boxes
  (`bg-red-50 … dark:bg-red-950`) become `border-<status>/40 bg-<status>/10 text-<status>`. Tints behind status
  text go up to 15 %, which the contrast test covers.
- `text-primary` becomes `text-link`, and `text-muted-foreground/70` becomes `text-muted-foreground`.

**7. Shell and shared components.**
- Sidebar: the active entry gets `aria-current="page"` and a 3 px bar in the `ring` colour at its left edge,
  expanded and collapsed. Buttons get the focus ring.
- Buttons, inputs, selects, tabs and switches share one focus ring (`ring-2 ring-ring`).
- Rows that use `hover:bg-muted…` use `hover:bg-accent/60`, visible on cards.

**Colours** (preview: `themes-preview.png` in this folder; all values checked against AC-3 and AC-4)

| `--color-…` | light | dark | matador | jurassic | abyss | sandstone |
|---|---|---|---|---|---|---|
| background | #f4f6fa | #0b1120 | #14070a | #08130c | #041218 | #f5ecdd |
| card | #ffffff | #1c2740 | #381a21 | #182c1f | #0e2933 | #fffaf0 |
| popover | #ffffff | #202c48 | #3d1d25 | #1b3123 | #11303b | #fffcf5 |
| muted | #eceff5 | #151e31 | #230f14 | #0f1e14 | #081c24 | #efe3d0 |
| accent | #d5deee | #2f3e5c | #542832 | #2a4834 | #1a4250 | #e2cdae |
| sidebar | #ebeff6 | #070c17 | #0d0406 | #040b07 | #020a0e | #efe4d1 |
| sidebar-accent | #d0dcf5 | #1b2c4d | #43131d | #1d4029 | #0e3d47 | #dfc4a4 |
| border | #d5dce8 | #2c3a55 | #4d2630 | #2a4634 | #1b4250 | #dccbb0 |
| input | #c3ccdb | #3c4c6b | #64343f | #3a5c46 | #2a5868 | #c8b392 |
| foreground | #0b1220 | #eef2f9 | #fbf0ea | #eff5e6 | #e8f6f7 | #2b1d12 |
| muted-foreground | #526077 | #a3b1c8 | #cfaeaa | #a9bfa6 | #9cbcc4 | #6b5440 |
| primary | #2159d6 | #7aa8ff | #da1e37 | #7ccf5f | #35d0c0 | #a3431c |
| primary-foreground | #ffffff | #0a1226 | #ffffff | #071a08 | #02201d | #ffffff |
| ring | #2563eb | #7aa8ff | #f2b93f | #f0b040 | #35d0c0 | #a3431c |
| sidebar-foreground | #334155 | #c3cee0 | #e3cbc6 | #c9d8c2 | #bcd6db | #4f3b2a |
| sidebar-accent-foreground | #1a3a94 | #cfe0ff | #ffd77a | #dff5b0 | #b5fff4 | #6b2508 |
| destructive | #b01818 | #ff8b8b | #ff9a6b | #ff9080 | #ff8f8f | #a31a1a |
| destructive-foreground | #ffffff | #2a0707 | #2a0d02 | #2b0805 | #2a0707 | #ffffff |
| success | #136c38 | #4fd68a | #7fcf8a | #6fdca0 | #63d98f | #365c10 |
| warning | #8a4b06 | #f5b84a | #f2b93f | #f0b040 | #f3bd55 | #7f4600 |
| info | #0a6190 | #64c3f8 | #8cc4ec | #74c7e6 | #72bfff | #195878 |
| highlight | #7a35c4 | #c9a2ff | #dba6f0 | #cdadf5 | #c2a8ff | #7a3a9c |
| link | #2159d6 | #7aa8ff | #ff8f88 | #7ccf5f | #35d0c0 | #a3431c |
| warning-foreground | #ffffff | #261700 | #261700 | #261700 | #261700 | #ffffff |

## Contract Changes

No IPC channel changes. The settings type gains values (additive):

```ts
export type ThemeId = 'light' | 'dark' | 'matador' | 'jurassic' | 'abyss' | 'sandstone';
export type ThemeSetting = ThemeId | 'system';
export const THEMES: readonly { id: ThemeId; label: string; base: 'light' | 'dark' }[];
export function themeSetting(value: unknown): ThemeSetting;   // unknown → 'dark'
// GeneralConfig
theme: ThemeSetting;
```

## Data & Persistence

`general.theme` in `~/.developer-cockpit/config.json` may hold the new ids. No migration. An unknown value stays
in the file until the user saves settings; it is only read as `dark`.

## Events & Messaging

None — a theme is applied within the renderer.

## Domain, State & Orchestration

- Setting → applied theme: an id applies itself; `system` applies `dark` or `light` by the desktop; anything
  else applies `dark`.
- The document element always carries exactly one base class and one `data-theme`.

## Alternatives & Decisions

- **D1 — Themes as CSS variable blocks.** Rejected: colours in TypeScript, set as inline styles. It would need a
  second mechanism beside Tailwind's variables, and samples and stylesheet could differ.
- **D2 — Base class plus `data-theme`.** Rejected: a class per theme only. Every `dark:` style and the stage
  colours would then have to list all dark themes.
- **D3 — Status colours as theme colours.** Rejected: keeping `text-red-600 dark:text-red-400` pairs. They would
  work once the variant is fixed, but not on tinted surfaces such as Sandstone, and nothing could check them.
- **D4 — Separate `link` colour.** Rejected: one accent for fills and text. In Matador it made buttons salmon.
- **D5 — Dark button labels in dark themes** (except Matador's primary button). Light accents with dark labels
  read better on dark surfaces than white on mid-blue (3.68 today).
- **D6 — Exceptions to AC-7**, listed in the test with their reason:
  - `OutputConsole.tsx` (`zinc`): a terminal, always dark;
  - `bg-white` behind sketches in `PresentationMode.tsx`: the drawings assume white paper;
  - `bg-black/…` backdrops of dialogs: not a status colour.
  - `ciGraph.ts` holds Mermaid node styles, not Tailwind classes. Each node sets its own fill and text colour,
    so it is readable in every theme.
- **D7 — Changed during implementation: `isDark` is derived, not stored.** The store keeps `desktopDark`, and
  `isDarkTheme(state)` works out the base from it and the setting, because a stored copy could disagree with the
  setting. The document follows the store through a subscription, and the `matchMedia` listener is added at the
  first load.
- **D8 — Changed during implementation: the default border colour moves into `@layer base`.** The unlayered
  `* { border-color }` rule beat every `border-<colour>` class, so status borders and input borders never showed.
  `darkVariant.test.ts` covers it.
- **D9 — Changed during implementation: selected rows use `accent`.** With the stronger hover, `bg-muted` made a
  selected row weaker than a hovered one. The selected Dashboard tile now fills its whole card.
- **D10 — Changed after the review: coloured text stays on tested surfaces.** Git status badges bring their own
  `bg-card` surface, since their rows can be selected. Links take the text colour on hover, and the presentation
  toggles use the text colour. Selected list entries and the active tab use `accent` everywhere. Matador's `primary`
  is slightly lighter (`#da1e37`), so that a switch reaches 3:1 on a card. The tests cover each of these.
- No new dependency. The stylesheet test compiles with `@tailwindcss/node`, which `@tailwindcss/vite` installs.

## Risks & Mitigations

- **Many small class changes in views.** Behaviour stays the same; the existing view tests, the scan test for
  AC-7 and a look at the running app in each theme contain it.
- **An opacity too weak or strong for a tint.** The contrast test includes status text on its 15 % tint.
- **A theme block misses a colour**, so that light shows through. The test demands every `@theme` colour in every
  block.
- **An older cockpit reads a new theme name.** It applies no theme class and shows its light colours until a theme is
  chosen. Accepted in the proposal.
- **Excalidraw** keeps its own light look, as today.

## Test Strategy

| AC | Level | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | renderer (jsdom) | `test/renderer/ThemeSettings.test.tsx`#"offers every theme with colour samples", #"applies and saves the picked theme" | Seven options; six with a sample; after Save the `data-theme`, base class and saved config |
| AC-2 | unit + renderer | `test/renderer/themeStore.test.ts`#"applies the saved theme", #"falls back to dark for an unknown or malformed value" | `data-theme` and class; other settings kept; no error logged |
| AC-3 | unit | `test/renderer/themeColors.test.ts`#"text contrast (<theme>)" | At least 4.5 for all pairs, status text on its tint included; focus ring at least 3 |
| AC-4 | unit | `test/renderer/themeColors.test.ts`#"surface levels (<theme>)", #"defines every colour (<theme>)" | Four different surfaces; hover 1.15; card 1.25 in dark-based themes |
| AC-5 | unit | `test/renderer/stageColors.test.ts` (existing, extended) | The limits hold for each theme's base, and no theme block overrides a stage colour |
| AC-6 | unit + renderer | `test/renderer/darkVariant.test.ts`#"dark: follows the cockpit's theme"; `themeStore.test.ts`#"follows the desktop only with System"; `test/renderer/editorTheme.test.tsx`; `MermaidDiagram.test.tsx` (extended) | Compiled CSS uses `.dark` and no media query; desktop change applied; editor and Mermaid theme per base; no fixed `vs-dark` left |
| AC-7 | unit | `test/renderer/themeClasses.test.ts`#"no fixed palette colours outside the exceptions" | Scan of `src/renderer`; every exception is still in use |
| AC-8 | renderer (jsdom) | `test/renderer/Sidebar.test.tsx`#"marks only the active entry", expanded and collapsed | One `aria-current="page"`, one marker |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | Theme names and colours name no project |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | Only colours change in those views |
| P-03 | The renderer reaches the system only through preload IPC | comply | Themes use the DOM and the existing `config.save`; no Node import |
| P-04 | External commands run without a shell, with validated arguments | n/a | No command is run |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No handler changes |
| P-06 | Settings and contracts evolve compatibly | comply | The values are additive; unknown ones read as `dark`; the default stays `dark` |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | See Test Strategy; tests are written before each step |
| P-08 | Simplicity and dependencies | comply | One stylesheet mechanism, no new dependency |
| P-09 | Documentation follows behaviour | comply | See Knowledge Base Updates |

## Knowledge Base Updates

- `README.md`, Personal settings: names the themes.
- `spec/02-architecture.md`, Themes: base class, `data-theme`, how to add a theme, which colour for what.
- `spec/03-views.md`: the Settings table's themes and picker, the sidebar's active marker, editors following the
  theme.
- `spec/04-data-model.md`: the values of `general.theme` and the fallback.
