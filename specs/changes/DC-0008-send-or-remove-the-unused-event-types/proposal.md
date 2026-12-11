# Proposal — DC-0008: Send or remove the unused event types

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

`src/shared/types/events.ts` declares the WebSocket event types the main process may broadcast.
Three of them, `config:changed`, `kb:updated` and `git:changed`, are never sent. DC-0004 found this
while documenting the event bus, and `spec/02-architecture.md` currently says "nothing sends
those today".

The ticket's goal assumed some views listen for them. A search of `src/`, `test/` and `e2e/` shows
nothing does: no `useEventBus` or `eventBus.on` call names any of the three. Each view already
refreshes another way:
- **Git Overview** refreshes on `file:changed`.
- **The knowledge-base views** re-read when they open or on Refresh.
- **Settings** writes the configuration itself.

The unused names mislead readers into thinking these refreshes exist. They also force the
architecture document to explain an exception. Nothing breaks if we do nothing, but the event
contract stays wrong.

## What Changes

- Remove `config:changed`, `kb:updated` and `git:changed` from `EventType` in
  `src/shared/types/events.ts`. Every remaining type has a sender.
- `spec/02-architecture.md`, Event bus: drop the sentence saying these three types are declared but
  never sent. The events table then lists exactly the declared types.
- A new test checks the event contract both ways:
  - every type declared in `EventType` is sent somewhere in `src/`;
  - every type in the architecture document's events table is declared.
- No behaviour changes: nothing sent or received these events.

## Scope

### In scope

- The type removal, the architecture document edit and the contract test.

### Out of scope

- Adding new live refreshes, such as sending `git:changed` after a commit or `config:changed`
  after a save. Each would be a feature with its own sender, debounce and listener, and no view
  needs one today. A later ticket can add a type together with its sender.
- Changing how existing events are sent or received.

## Acceptance Criteria

- **AC-1** — Given `src/shared/types/events.ts`, when the contract test reads `EventType`, then it
  does not contain `config:changed`, `kb:updated` or `git:changed`.
- **AC-2** — Given every type declared in `EventType`, when the contract test searches `src/` for
  code that sends it (a quoted `'<type>'` outside `src/shared/types/events.ts` and outside
  `useEventBus`/`eventBus.on` listener calls), then each type has at least one sender.
- **AC-3** — Given the events table in `spec/02-architecture.md`, when the test reads it, then
  the table lists exactly the types declared in `EventType`, and the document no longer mentions
  `config:changed`, `kb:updated` or `git:changed`.
- **AC-4** — Given a sample declaration with a type that has no sender, or a table row that is not
  declared, when the test's checker reads it, then it reports that type by name.
- **AC-5** — Given the change, when `npm run typecheck` and `npm test` run, then both pass.
  Typecheck passing shows no code referred to the removed types.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | The internal WebSocket event union shrinks by three unused members. No sender or listener existed, so nothing breaks. |
| Data (tables, migrations) | None |
| Events / Kafka topics | No Kafka topics. The WebSocket event bus loses three type names that were never sent. |
| Consumers (oms-ui, downstream) | None. The renderer is the only consumer, and it never listened for these types. |
| Knowledge base | `spec/02-architecture.md`, Event bus section |

## Open Questions

- [resolved] Send the three events or remove them? → Remove them. Assumption: no view listens for
  them, so sending them would add features nobody consumes. Removing them is reversible: a later
  ticket can add a type back with its sender and listener. If you would rather have one of these
  live refreshes, such as Git Overview refreshing after a commit, say so at approval and I will
  reopen the proposal.
