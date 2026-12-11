# Design — DC-0008: Send or remove the unused event types

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

The main process broadcasts `CockpitEvent`s over the cockpit WebSocket
(`src/main/websocket/server.ts`). The renderer's event bus (`src/renderer/lib/event-bus.ts`)
dispatches them to subscribers (`useEventBus`, `eventBus.on`). The type union is `EventType` in
`src/shared/types/events.ts`.

Each type is sent from one of these places:

| Event types | Sent from |
|---|---|
| `file:*` | `WatcherService.ts:118` |
| `specs:tickets-changed` | `WatcherService.ts:134` |
| `storyboards:changed` | `StoryboardService.ts:183` and `:212` |
| `connection:status` | `websocket/server.ts:24`; the renderer's event bus also emits it locally |
| `ai:*` | `AiService.ts:194`–`252` and `ipc/ai.ipc.ts` |

`config:changed`, `kb:updated` and `git:changed` appear only in `events.ts` and in one sentence of
`spec/02-architecture.md:118`. A repository-wide grep, excluding `node_modules`, `dist` and the
ticket folders, finds nothing else.

The Events section of `spec/02-architecture.md` (lines 102–119) has a table listing each sent type
with its sender. A sentence after the table names the three unsent types.

Closest existing example: `test/docs/docReferences.test.ts` (DC-0007) and
`test/main/noProjectSpecifics.test.ts`. Both are repository-reading tests with a pure checker
function and a sample-input test.

## Approach

1. **`src/shared/types/events.ts`:** delete the three union members `'config:changed'`,
   `'kb:updated'` and `'git:changed'`. Nothing else in the file changes. `npm run typecheck` proves
   that no code names them.
2. **`spec/02-architecture.md`, Events:** replace the start of the paragraph after the table. The
   phrase "The types are in `src/shared/types/events.ts`, which also declares `config:changed`,
   `kb:updated` and `git:changed`; nothing sends those today." becomes "The types are in
   `src/shared/types/events.ts`; each one has a sender in the table above." The rest of the
   paragraph (who refreshes on what, actions never travel over the WebSocket) stays as it is.
3. **New test `test/main/eventContract.test.ts`.** The helpers are local to the test, as in
   DC-0007:
   - `declaredTypes(source)`: the quoted members of the `export type EventType = … ;` block, with
     `//` comments stripped first.
   - `tableTypes(markdown)`: the backticked names in the first cell of each table row in the
     `## Events` section, up to the next `## ` heading. The header row is skipped.
   - `sentTypes(files)`: every declared type that appears as a quoted literal (`'t'` or `"t"`) in a
     file under `src/main/`.
   - `checkEventContract({ declared, sent, table })`: returns findings, each naming one type:
     - `no sender: <t>` for a declared type that is never sent;
     - `not declared: <t>` for a table entry missing from `EventType`;
     - `not in table: <t>` for a declared type missing from the table.

   Tests:
   - **AC-4:** sample inputs give exactly the expected findings.
   - **AC-1 to AC-3:** the real files give no findings. `events.ts` and `02-architecture.md`
     contain none of the three names.

Mapping from the proposal's What Changes: bullet 1 is step 1, bullet 2 is step 2, and bullet 3 is
step 3.

## Contract Changes

`EventType` is an internal TypeScript union shared by the main process and the renderer of one
app. It is not a published API. Three members are removed. Nothing sent or listened for them, so
no sender or listener changes. The compiler would reject any remaining use. Compatibility: no
consumer is affected, so this is compatible (P-06).

## Data & Persistence

None — no stored data names event types. Events are broadcast live and never persisted.

## Events & Messaging

Three unused event type names are removed from the WebSocket event bus. No event that is sent
today changes in name, payload, sender or timing.

## Domain, State & Orchestration

None — no state, validation or orchestration changes.

## Alternatives & Decisions

- **Decision: remove the types rather than send them.** Approved in the proposal. Sending them
  would need new senders and debouncing with no listener to benefit.
- **Decision: a sender is a quoted type literal in a file under `src/main/`.** Alternatives:
  - parse `broadcast(...)` calls: rejected, because the AI events are built as `AiEvent` objects
    in `AiService.ts` and wrapped later, so a call-site parse would miss them;
  - search the whole of `src/` minus listeners: rejected, because it needs listener detection.

  Every event type is sent from the main process (`connection:status` too, from `server.ts`). The
  renderer only listens, apart from the event bus's local `connection:status`. So `src/main/` is
  the honest place to look. A type named only in a main-process comment or an IPC channel would
  count as sent, which is a false pass. It is accepted because the declared union is small and
  reviewed, and the test only needs to catch types that nothing mentions.
- **Decision: the test lives in `test/main/eventContract.test.ts`,** next to the other contract
  tests of the main process, with its helpers inside the test file (the DC-0007 pattern). No
  production code is added for it.
- No new dependencies or build changes (P-08).

## Risks & Mitigations

- **A type is used somewhere the grep missed,** such as a dynamic string. Mitigation: `npm run
  typecheck` fails on any typed use of a removed member, and the full test suite runs in verify.
- **The table parser drifts from the document format.** Mitigation: the AC-3 test asserts the
  parsed table is non-empty and contains `file:changed`, so a broken parser fails loudly instead
  of passing on an empty set.
- **The sender heuristic passes too easily** (see Decisions). This is accepted and recorded in the
  test's header comment.

## Test Strategy

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | unit | `test/main/eventContract.test.ts` › "EventType declares no unused types" | `declaredTypes(events.ts)` contains none of `config:changed`, `kb:updated`, `git:changed`, and is non-empty |
| AC-2 | unit | `eventContract.test.ts` › "the event contract holds for the repository" | `checkEventContract` on the real files reports no `no sender` finding |
| AC-3 | unit | `eventContract.test.ts` › "the event contract holds for the repository" and "the architecture document matches the declared types" | no `not declared` or `not in table` findings; the table is non-empty and includes `file:changed`; `02-architecture.md` does not contain the three names |
| AC-4 | unit | `eventContract.test.ts` › "the checker reports a type without a sender and an undeclared table row" | sample inputs yield exactly `no sender: x:unsent`, `not declared: y:ghost` and `not in table: …` |
| AC-5 | build | `npm run typecheck` and `npm test` via `spec verify` | both exit 0 (evidence log) |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | No project names are added; only generic event types are removed. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view or infrastructure action changes. |
| P-03 | The renderer reaches the system only through preload IPC | comply | The WebSocket stays a broadcast with no client-to-server messages. Only unused type names are removed. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No external commands are involved. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC handler changes. |
| P-06 | Settings and contracts evolve compatibly | comply | The internal event union loses three members that nothing sends or receives, so no consumer is affected (see Contract Changes). |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | `eventContract.test.ts` is written first and fails on today's tree (`no sender` for the three types, a mention in the doc). Every AC maps to a test above. |
| P-08 | Simplicity and dependencies | comply | A deletion, one sentence of documentation and one test file. No new dependencies. |
| P-09 | Documentation follows behaviour | comply | `spec/02-architecture.md` Events is updated in the same ticket, and the test keeps the table and the union in step. |

## Knowledge Base Updates

- `spec/02-architecture.md`, Events: drop the sentence about the three declared-but-unsent types,
  and say that every declared type has a sender in the table.
