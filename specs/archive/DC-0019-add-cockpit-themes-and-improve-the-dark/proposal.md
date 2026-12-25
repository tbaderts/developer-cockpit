# Proposal — DC-0019: Add cockpit themes and improve the dark theme

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The cockpit offers a light and a dark theme (or whichever the operating system uses). The requester
wants more themes, among them "matador" and "jurassic", a better dark theme and a better-looking
cockpit.

The dark theme, which is the default, has measurable weaknesses (WCAG contrast ratios of the current
tokens in `src/renderer/styles/globals.css`):

- **Flat surfaces.** A card has a contrast of only 1.22 to the page. The hover and selection colour is
  the same colour as a card (1.00), so hovering a button or list entry on a card shows nothing. The
  sidebar has the same colour as the page.
- **Text that is hard to read.** The label of a primary button reaches 3.68, and red error text on a
  card 3.03. The usual minimum for normal text is 4.5.

Two faults would also spoil every new theme:

- **74 `dark:` styles follow the operating system, not the cockpit's theme.** With the dark theme on a
  light desktop, warnings, badges and code show their light variant, and the reverse.
- **Fixed colours.** Many status texts use one fixed Tailwind colour. In the light theme, `red-400` on
  white has a contrast of 2.89 and `amber-400` 1.72. Five of the six Monaco editors are always dark.

Without this ticket, new themes would show the same flat surfaces and wrong colours in new shades.

## What Changes

- **Four new themes** in Settings → General → Theme, next to Light, Dark and System:

  | Theme | Base | Look |
  |---|---|---|
  | Matador | dark | near-black wine red surfaces, cape-red accent, gold highlights |
  | Jurassic | dark | deep jungle green surfaces, fern-green accent, amber highlights |
  | Abyss | dark | blue-black deep-sea surfaces, teal accent |
  | Sandstone | light | warm paper surfaces, terracotta accent |

- **A better dark theme:** page, sidebar, card and hover become distinct levels, and text and button
  labels become readable.
- **A theme picker with colour samples:** each entry shows the theme's page, card and accent colours.
- **A refreshed look in all themes:** a clearer marker on the active sidebar entry, a consistent focus
  ring, native controls and scrollbars that match the theme.
- **Status colours (success, warning, error, information) come from the theme** in every view, so they
  stay readable in each one.
- **Editors, diagrams and `dark:` styles follow the cockpit's theme**, not the operating system. With
  System selected, the cockpit follows a change of the operating system at once.

Nothing breaks: saved `light`, `dark` and `system` settings keep working.

## Scope

### In scope

- The four themes, the improved dark theme and the corrections to the light theme that the contrast
  criteria need.
- The shell and shared components: sidebar, status bar, cards, buttons, tabs, tables, inputs, dialogs.
- Replacing fixed status colours in the views by theme colours.
- Monaco editors and Mermaid diagrams: light or dark to match the theme.
- README and `spec/` documents.

### Out of scope

- Themes made by the user or stated in `cockpit.yaml`.
- Rearranging views, new icons, new fonts, spacing changes in single views, or artwork (no bull or
  dinosaur pictures).
- Own Monaco or Mermaid colour schemes per theme: they use their light or dark scheme.
- Applying a theme before Save, as a live preview.
- Exports (storyboard HTML and PDF), which stay light, and presentation mode's layout.

## Acceptance Criteria

- **AC-1** — Given the General settings, when the user opens the Theme list, then it offers Light, Dark,
  Matador, Jurassic, Abyss, Sandstone and System, and every entry except System shows samples of that
  theme's colours; when the user picks one and saves, then the document carries that theme and the saved
  configuration names it.
- **AC-2** — Given a `config.json` with a saved theme, when the cockpit loads, then that theme is
  applied; given an unknown or malformed theme value, then the dark theme is applied, the other settings
  are kept and no error is shown.
- **AC-3** — Given each of the six themes, when contrast is computed from its colours, then every text
  colour on the surface it is used on (body, muted, card, popover, sidebar, active sidebar entry, button
  labels, and the four status colours on page and card) reaches at least 4.5:1, and the focus ring at
  least 3:1 against page and card.
- **AC-4** — Given each of the six themes, when its surfaces are compared, then page, card, hover and
  sidebar are four different colours, and the hover colour has a contrast of at least 1.15 to the card and
  to the sidebar; and in each dark-based theme the card has at least 1.25 to the page (the current dark
  theme has 1.22, and 1.00 for hover on a card).
- **AC-5** — Given each of the six themes, when the seven ticket stage colours are checked, then
  neighbouring stages stay distinguishable, also with protan, deutan and tritan colour vision, by the
  limits the stage colour test uses today.
- **AC-6** — Given a dark-based theme on a light desktop, or a light-based theme on a dark desktop, when
  a view, a Mermaid diagram or a Monaco editor is shown, then it uses the variant of the cockpit's theme;
  given System, when the operating system changes between light and dark, then the cockpit follows without
  a restart.
- **AC-7** — Given the renderer's source, when it is scanned for fixed Tailwind palette colours used for
  status text, backgrounds or borders, then none is found outside a documented list of exceptions, so
  that status colours come from the theme.
- **AC-8** — Given the sidebar, when a view is active, then its entry is exposed as the current page
  (`aria-current="page"`) and carries an accent marker that no other entry has, expanded and collapsed.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none. The type of the `general.theme` setting gains four values (additive) |
| Data (tables, migrations) | none. `~/.developer-cockpit/config.json` needs no migration |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none. An older cockpit version that reads a new theme name would not know it; choosing a theme there fixes it |
| Knowledge base | `README.md` (Personal settings), `spec/02-architecture.md` (Themes), `spec/03-views.md` (Settings, diagrams, sidebar), `spec/04-data-model.md` (theme values) |

## Open Questions

- [resolved] What should Matador and Jurassic look like? → assumption: colour themes as in the table above
  (wine red, cape red and gold; jungle green, fern and amber), without artwork.
- [resolved] Which further themes? → assumption: Abyss (dark, teal) and Sandstone (light, warm), so that
  there is also a second light theme.
- [resolved] How far does "enhance the visual appearance" go? → assumption: colours, surfaces, focus and
  the shared components in every view. Layouts of single views stay as they are.
- [resolved] Which theme is the default? → assumption: Dark stays the default, in its improved form.
