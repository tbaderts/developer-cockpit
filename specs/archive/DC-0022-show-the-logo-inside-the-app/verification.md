# Verification — DC-0022: Show the logo inside the app

> **Is the goal really met?** Every claim here must point to evidence: a passing test, a file in
> `evidence/`, a command output.

## Acceptance Criteria Results

All tests below ran and passed in evidence/developer-cockpit-2.log.

| AC | Criterion (short) | Evidence | Result |
|---|---|---|---|
| AC-1 | The expanded sidebar is headed by the logo | `Sidebar.test.tsx`#"the expanded sidebar is headed by the logo" | PASS |
| AC-2 | The collapsed sidebar shows the mark as its expand button | `Sidebar.test.tsx`#"the collapsed sidebar shows the mark as its expand button". It is a native button, so Enter and Space press it | PASS |
| AC-3 | The loading screen shows the logo and "Loading..." | `AppLoading.test.tsx`#"shows the logo while the settings load" | PASS |
| AC-4 | Theme colours, contrast at least 3:1 in all six themes | `themeColors.test.ts`#"logo contrast (<theme>)" for each theme; `Logo.test.tsx`#"takes its colours from the theme" | PASS |
| AC-5 | The About box gets the app icon, in both runs | `menu.test.ts`#"the About box shows the app icon in a development run", #"… in a packaged app"; `windowIcon.test.ts`#"finds the icon in a development run", #"finds the icon in a packaged app" | PASS |
| AC-6 | The app and the logo files share the same outlines | `brand.test.ts`#"the mark is the same drawing everywhere", #"the app's lettering is the logo's" | PASS |
| AC-7 | The mark fills at least 70 % of the icon's tile; PNG at least 512 × 512 | `brand.test.ts`#"the mark fills the app icon"; `packaging.test.ts`#"the configured icons exist and are large enough" | PASS |

## Goal Assessment

The goal is to use the logo in the app itself. It now heads the sidebar, is the expand button when the sidebar is collapsed, shows while the app loads
and is in the About box. The app icon's mark is larger, which settles DC-0021's follow-up.

Also observed, outside the automated tests: the real sidebar and the logo were rendered in Chrome in all six themes and look right. In the collapsed
sidebar the arrow replaces the mark on hover and on keyboard focus.

Not observed: the native About dialog was not opened, and the app was not started in Electron. The tests check what the dialog is given.

## Policy Review

| Policy | Title | Result | Notes |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | PASS | Only the cockpit's own name and drawing |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | N/A | No infrastructure view changes |
| P-03 | The renderer reaches the system only through preload IPC | PASS | The logo is inline SVG; the renderer reads no file |
| P-04 | External commands run without a shell, with validated arguments | N/A | No command is run |
| P-05 | IPC handlers resolve to typed results and never throw | N/A | No handler changes |
| P-06 | Settings and contracts evolve compatibly | N/A | No setting or contract changes |
| P-07 | Test first, every acceptance criterion is proven by an automated test | PASS | The new tests failed first; see the table above |
| P-08 | Simplicity and dependencies | PASS | One small component, no new dependency |
| P-09 | Documentation follows behaviour | PASS | `spec/02-architecture.md` and three view sketches |

## Reviews

| Review | Ran | Findings |
|---|---|---|
| code-review | yes | 0 |
| security-review | n/a: no security-relevant path is changed | 0 |
| acceptance-review | yes | 3 |

| Finding | Source | What | Resolution | Notes |
|---|---|---|---|---|
| F-1 | acceptance-review | No test covered the swap of mark and arrow | fixed | `Sidebar.test.tsx` asserts the classes; the swap was also checked in Chrome |
| F-2 | acceptance-review | `Logo.test.tsx` accepted either theme colour on any path | fixed | It now asserts the exact class of each path |
| F-3 | acceptance-review | A badly wrapped paragraph in `spec/02-architecture.md` | fixed | Rewrapped |

The three fixes came after the reviews and before the full `spec verify`; they change two tests and one paragraph, no application code.

## Automated Evidence

`evidence/last-run.json`, 2026-12-31T11:55:57Z: pass. Policy check without errors or warnings; `npm run typecheck` exit 0; `npm test` exit 0 (1206
passed and 4 skipped, all in `OkfCli.test.ts`, which this ticket does not touch; then the perf test).

## Follow-ups

None.

## Verdict

Verdict: GOAL MET
