# Proposal — DC-0022: Show the logo inside the app

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

DC-0021 gave the project a logo for its GitHub page and the window icon. Inside the app nothing shows it: the sidebar is
headed "Dev Cockpit" in plain text, a short form used nowhere else, and the loading screen and the About box show plain text
too. The app and its page do not look like one product. The review of DC-0021 also found the logo too small in the app
icon to be read at 16 pixels, the size of a title bar or a task list.

A mock-up in all six themes is in [drafts/in-app.png](drafts/in-app.png).

## What Changes

- The sidebar is headed by the logo with the full name, in place of "Dev Cockpit".
- In the collapsed sidebar the button that expands it shows the logo's mark, and an arrow while it is hovered or focused.
- The loading screen shows the logo.
- The About box shows the app icon.
- The logo follows the theme: the text colour, and the theme's own accent in place of the blue.
- The mark in the app icon is about a quarter larger.

## Scope

### In scope

- The sidebar's header, the loading screen, the About box and the app icon.

### Out of scope

- The themes' colours, the font of the app, and the layout of the views.
- The banner, the logo files and the link preview.
- The name of the app in texts, menus and the window title. It is "Developer Cockpit" already.

## Acceptance Criteria

- **AC-1** — Given the expanded sidebar, when it renders, then its header holds one image with the accessible name "Developer
  Cockpit", the text "Dev Cockpit" is gone, and the button "Collapse sidebar" collapses it.
- **AC-2** — Given the collapsed sidebar, when it renders, then its header holds one button, named "Expand sidebar", that shows
  the mark; and when it is pressed, by mouse or keyboard, then the sidebar expands.
- **AC-3** — Given the settings are still loading, when the app renders, then it shows the image "Developer Cockpit" and the text
  "Loading...".
- **AC-4** — Given each of the six themes, when the logo is shown, then its colours come from the theme, and both have a contrast of
  at least 3:1 on the sidebar and on the page background.
- **AC-5** — Given the About box, when it is opened, then it is given the app icon's file, which exists in a development run and in a
  packaged app.
- **AC-6** — Given the logo in the app and the logo files in `spec/images/`, when their drawings are compared, then the mark and the
  letters are the same outlines.
- **AC-7** — Given the app icon, when its source is read, then the mark is at least 70 % as wide as the tile and lies within
  it, and the PNG is at least 512 × 512.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | none; users see the logo in the sidebar, the loading screen and the About box, and a larger mark in the icon |
| Knowledge base | `spec/02-architecture.md` (window layout); the sketches of the views if they show the sidebar's header |

## Open Questions

- [resolved] The logo's blue in every theme, or the theme's accent? → assumption: the accent. A fixed blue would clash with Matador
  and Sandstone. The window icon stays blue, since it is seen outside the app.
- [resolved] What does the collapsed sidebar show, which has room for one thing? → assumption: the mark, as the expand button. The
  arrow appears on hover and focus.
- [resolved] Is the larger mark in the icon wanted? → assumption: yes. It changes the drawing approved in DC-0021, so approving this
  proposal approves it.
