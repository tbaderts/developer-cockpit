# Proposal — DC-0021: Give Developer Cockpit its own logo and banner

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The README opens with a white banner in five colours, with a small gauge and a name set in whatever
font the reader's computer has. It has no logo files, and the project's link preview on GitHub is the
generated default. The app itself has no icon: its window shows Electron's, and `electron-builder.yml`
names `build/icon.ico`, a file that does not exist. The maintainer wants the project to look as cared
for as its content, with an identity of its own: the cockpit is a general tool, not a part of any
project it opens (P-01).

Drafts are in [drafts/](drafts/). The logo is a terminal prompt inside an instrument gauge: a
developer's tool, and a cockpit. The name is set in B612, a typeface made for cockpit displays.

## What Changes

- The README opens with a new dark banner: the logo, the name, one line on what the app is, and its
  main areas.
- The repository gains the logo for light and for dark backgrounds, and the source of the link preview.
- The app's window and its installers show the logo as their icon.

## Scope

### In scope

- `README.md` and `spec/images/`: banner, logo files, link preview source.
- The app icon: the window and electron-builder.

### Out of scope

- The app's themes, colours and layout, and the diagrams and view sketches in `spec/images/`.
- Loading B612 in the app. Only its outlines are used, in the logo.
- Uploading the link preview, and the repository's description and topics on GitHub. They are settings
  of the GitHub repository, not files.

## Acceptance Criteria

- **AC-1** — Given the repository, when `README.md` is read, then its first image is the new banner,
  its alternative text names Developer Cockpit and "spec-driven development", and the documentation
  check passes.
- **AC-2** — Given the banner, both logo files and the link preview source, when their SVG is read,
  then the name is drawn with the same letter outlines in all four apart from position and scale, and
  no text element holds the name.
- **AC-3** — Given every logo file, when its SVG is read, then it has a title that contains "Developer
  Cockpit" and loads no font, image or script from outside.
- **AC-4** — Given the link preview source, when its size is read, then it is 1280 × 640.
- **AC-5** — Given the electron-builder configuration, when the icon files it names are looked up, then
  each exists and is at least 512 × 512 pixels, or an `.ico` that holds a 256 × 256 image.
- **AC-6** — Given the app starts, when the main window is created, then it is given an icon file that
  exists, in a development run and in a packaged app.
- **AC-7** — Given the new files, when they are searched for the name of another project (P-01), then
  there is no match.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none; users see a new window and installer icon |
| Knowledge base | none; `spec/images/banner.svg` is replaced |

## Open Questions

- [resolved] Which of the three concepts in `drafts/concepts.png`? → assumption: A, the prompt gauge. It
  says both "developer" and "cockpit", continues the present gauge and stays readable at 16 pixels.
- [resolved] Which colours? → assumption: the blue of the app's own theme on its dark background.
- [resolved] May the letters be used? → assumption: yes. B612 is under the SIL Open Font License, which
  does not restrict artwork made with it. No font file is added.
