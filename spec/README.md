# Developer Cockpit · design and reference

How the cockpit is built and how each part behaves, in more depth than the
[repository README](../README.md). These documents describe the code as it is; when the code
changes, the document that describes it changes in the same ticket (architecture policy P-09).

This folder is also the cockpit's own knowledge base: the repository's `cockpit.yaml` sets
`knowledgeBase.root: spec`, so opening this repository in the cockpit shows these pages in the
Knowledge Base view. Not to be confused with [`specs/`](../specs/README.md), which holds the spec
workflow's tickets, policies and engine.

## Documents

| Document | What it covers |
|---|---|
| [01 · Overview](01-overview.md) | Purpose, goals, design principles and non-goals. |
| [02 · Architecture](02-architecture.md) | Electron layers, window layout, IPC, the service catalogue, events, configuration, build and tests, adding a view. |
| [03 · Views](03-views.md) | Every view in sidebar order: what it shows, what it does, which `cockpit.yaml` keys it reads. |
| [04 · Data model](04-data-model.md) | The files the cockpit reads and writes: `cockpit.yaml`, personal settings, spec tickets, knowledge-base documents, requirements, API Explorer files. |
| [05 · AI](05-ai.md) | Providers, keys, the AI Assistant, the knowledge-base chat, storyboard assists, usage. |
| [06 · Storyboards](06-storyboards.md) | Process journeys: user experience, storage model, evidence and drift, backend, exports, configuration. |

Diagrams are in [`images/`](images/), hand-written SVG checked by the documentation check
([`scripts/docs-check`](../scripts/docs-check/README.md)). The logo is there too: `banner.svg`, `logo-dark.svg` and
`logo-light.svg` (for dark and light backgrounds), `link-preview.svg` (the source of GitHub's social preview image) and
`icon.svg`, the source of the app icon.

## History

The cockpit was first built inside an order management system repository from a technology-neutral
blueprint. When it moved to its own repository and became project-neutral, the parts of that
blueprint that were never built, or only applied to that system, were removed (DC-0004); Git
history keeps them. The tickets that built the cockpit before then (SPEC-0002 … SPEC-0085) are in
that repository's spec archive.
