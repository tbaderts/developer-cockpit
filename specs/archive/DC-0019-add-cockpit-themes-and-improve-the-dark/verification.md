# Verification — DC-0019: Add cockpit themes and improve the dark theme

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output. "Looks right" is not evidence. The gate requires every AC to be
> PASS, every policy reviewed, fresh automated evidence, and the verdict `GOAL MET`.

## Acceptance Criteria Results

All tests are in `test/renderer/` and ran in the last `spec verify` (`evidence/developer-cockpit-2.log`).

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | Seven options with samples; the pick is applied and saved | `ThemeSettings.test.tsx`#"offers every theme with colour samples", #"applies and saves the picked theme" (six themes). In the running app: Jurassic picked, written to `config.json` and kept after a reload | PASS |
| AC-2 | Saved theme applied; unknown value shows dark | `themeStore.test.ts`#"applies the saved theme", #"falls back to dark for an unknown or malformed value" (eight values); `ThemeSettings.test.tsx`#"shows Dark for an unknown saved value, and saves it as Dark". In the running app: `volcano` showed Dark | PASS |
| AC-3 | Text at least 4.5:1, focus ring at least 3:1 | `themeColors.test.ts`#"text contrast" (six themes); `themeClasses.test.ts`#"coloured text keeps to the surfaces its contrast is tested on", #"text uses the readable colours at full strength" | PASS |
| AC-4 | Four distinct surfaces, visible hover | `themeColors.test.ts`#"surface levels" (six themes) | PASS |
| AC-5 | Stage colours stay distinguishable | `stageColors.test.ts` (both bases), #"no theme overrides a stage colour" | PASS |
| AC-6 | Views, diagrams and editors follow the cockpit; System follows the desktop | `darkVariant.test.ts`#"dark: follows the cockpit's theme"; `themeStore.test.ts`#"follows the desktop only with System"; `editorTheme.test.tsx`; `MermaidDiagram.test.tsx`#"uses the diagram theme of the base". In the running app: System switched with an emulated desktop change | PASS |
| AC-7 | No fixed palette colours outside the exceptions | `themeClasses.test.ts`#"no fixed palette colours outside the exceptions" | PASS |
| AC-8 | Active sidebar entry marked | `Sidebar.test.tsx`#"marks only the active entry" (expanded, collapsed) | PASS |

## Goal Assessment

The goal asks for additional themes, among them Matador and Jurassic, a better dark theme and a better-looking
cockpit.

- **Themes:** Matador, Jurassic, Abyss and Sandstone are selectable in Settings.
- **Dark theme:** a card now stands out from the page (1.27, before 1.22) and hover from a card (1.39, before 1.00).
  Button labels and error text are above 4.5 (before 3.68 and 3.03).
- **Appearance:** new surfaces, status colours, borders that show, one focus ring, clear selection and a marker on
  the active view, in every view. `themes-running-app.png` shows Dashboard and Settings in all six themes.

Whether the look pleases is the requester's judgement; they approved the palette preview with the design. Left out
on purpose, as in the proposal: artwork, layout changes, a live preview before Save, and own editor or diagram colour
schemes per theme. The look at the running app covered Dashboard and Settings in all six themes, and Git Overview,
Builds, API Explorer and Contracts in three. Docker was still loading. The other views were not looked at.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | Theme names and colours name no project; `noProjectSpecifics.test.ts` passes |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | Only colours change in the infrastructure views |
| P-03 | The renderer reaches the system only through preload IPC | PASS | No Node import in the renderer; saving uses the existing `config.save` |
| P-04 | External commands run without a shell, with validated arguments | N/A | No command is run or changed |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No IPC handler changes |
| P-06 | Settings and contracts evolve compatibly | PASS | `light`, `dark` and `system` work as before; an unknown value reads as `dark` |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | Each AC has tests; they were written and seen failing before each step |
| P-08 | Simplicity and dependencies | PASS | `package.json` unchanged; the test uses `@tailwindcss/node`, as the design declares |
| P-09 | Documentation follows behaviour | PASS | README and `spec/02`, `03` and `04` updated; docs check reports 0 errors |

## Independent Review

Two rounds by the spec-reviewer agent; no blocking finding.

**Round 1** (AC-3 weak):

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | major | Git status badges below 4.5 on a selected row | Fixed: own `bg-card` surface, tested |
| 2 | minor | Presentation toggles: link colour on a tint | Fixed: text colour |
| 3 | minor | Toast link on hover | Fixed: text colour on hover |
| 4 | minor | Element opacity weakens text | Fixed in the API Explorer. Kept in the workspace switcher, where it marks disabled entries |
| 5 | minor | Rows hover with less than the tested colour | Fixed: all at `accent/60`, tested |
| 6 | minor | Active tab hardly stands out | Fixed: `accent`, tested |
| 7 | minor | Matador's switch faint on a card | Fixed: lighter red, `primary` tested at 3:1 |
| 8 | minor | An unknown theme was saved back | Fixed: saved as `dark` |
| 9 | minor | Outdated comment in `TicketSwitcher.tsx` | Fixed |
| 10 | minor | No screenshots kept | Fixed: `themes-running-app.png` |

**Round 2:** all fixes confirmed, AC-3 proven, three minor points.

| # | Finding | Resolution |
|---|---|---|
| A | No test that the active tab uses `accent` | Fixed in `themeClasses.test.ts` |
| B | The "done" badge has no visible outline on a selected row; its label is readable | Follow-up |
| C | Row hover on a card tested at 1.12, not 1.15 | Fixed in `themeColors.test.ts` |

## Automated Evidence

`spec verify`, 2026-12-25 11:47 UTC, module developer-cockpit, on the final code:

- policy check: no errors, no warnings;
- `npm run typecheck`: exit 0;
- `npm test`: exit 0; 168 files with 1175 tests passed and 4 skipped (none of this ticket's), and the
  performance test passed.

The end-to-end suite (`npm run test:e2e`) was not run: it rebuilds `dist/` under the requester's running cockpit.

## Follow-ups

- The "done" stage badge blends into a selected row (review round 2, B).
- The Excalidraw editor stays light in every theme; it could follow the theme's base.

## Verdict

Verdict: GOAL MET
