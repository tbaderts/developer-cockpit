# Design — DC-0011: Offer request changes next to Approve

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `src/main/services/SpecTicketsService.ts` maps the CLI's JSON (`CliTicket` → `toSummary`) and turns
  a `SpecAction` into CLI arguments (`toArgs`). `approve` is the closest example: it checks
  `awaiting` and the git user first and returns `{ refused }` without running the CLI.
- `StageBadge` (`views/spec-tickets/StageProgress.tsx`) is the one badge used by the Dashboard table,
  the ticket switcher and the ticket header. The header adds a second badge, "awaiting approval of
  <stage>".
- `TicketActions.tsx` holds the buttons and dialogs; `lib/signals.ts` classifies log entries.
- Tests run a copy of the engine, `test/fixtures/spec-toolkit`. It predates SPEC-0153 and has neither
  the command nor the field.

## Approach

1. **Test engine.** Refresh `test/fixtures/spec-toolkit/tools/` from `specs/tools/` (as its README
   describes), keep the fixture's own `config.json`, and regenerate the snapshots in
   `test/main/__snapshots__/spec-cli/`. Their diff may only contain what the engine added.
2. **Main process.** `toSummary` maps `changesRequested`, or `null` when it is absent or malformed. A
   new `toArgs` case `request-changes`:
   - refuses empty feedback, a blocked ticket, a ticket that is not awaiting and a missing
     git user, each with its reason in `stderr`, like `approve`; the shared check moves into one
     helper;
   - otherwise runs `['request-changes', id, feedback, '--by', user]`.
3. **Badge.** `StageBadge` decides in this order: withdrawn, archived, blocked (red), awaiting (amber,
   "design · awaiting approval"), changes requested (amber outline, "design · changes requested"),
   stage. The header's separate awaiting badge is removed, since the badge now says it.
4. **Header.** With `changesRequested`: "Changes requested on design by Alice: <feedback>".
5. **Actions.** **Request changes…** follows **Approve…** under the same conditions (`awaiting` and
   not blocked, disabled while running or with unsaved edits). `RequestChangesDialog.tsx`, a sibling of
   `ApproveDialog.tsx`, has a multi-line field, a hint that line breaks are joined, and **Send
   back**, disabled until there is text.
6. **Signals.** `lib/signals.ts` gains `[/^changes requested on /, 'attention']`.

## Contract Changes

IPC types only, additive (`src/shared/types/specTickets.ts`):

```ts
export interface SpecChangesRequested { stage: string; feedback: string; by: string }

interface SpecTicketSummary {
  /** Feedback the stage was sent back with, until it is submitted again; null or absent otherwise. */
  changesRequested?: SpecChangesRequested | null;
}

type SpecAction = … | { kind: 'request-changes'; id: string; feedback: string };
```

It uses the existing `specTickets:run` channel.

## Data & Persistence

None — `ticket.md` is written by the spec CLI only.

## Events & Messaging

None — the CLI's write triggers the existing `specs:tickets-changed` event.

## Domain, State & Orchestration

The engine owns the transition: awaiting → same stage, not approved, with `changesRequested`; the next
`spec advance` clears it. Refusals use the existing action result (`exitCode: 1`, reason in `stderr`),
which the view already shows.

## Alternatives & Decisions

- **D-1: feedback starting with `--` is allowed.** The other text actions refuse it, because older
  engines read it as an option. The installed engine takes it as text (oms SPEC-0166). With an older
  engine the CLI refuses with its usage and writes nothing. Lifting the limit for the other actions
  is a separate change.
- **D-2: one badge with the state in it**, not a second badge beside it. Rejected: an extra badge in
  the table and the switcher, where a row has little room and the stage would still look active.
- **D-3: a dialog of its own**, not another branch of the shared note/block/reopen/withdraw dialog.
  That one is a one-line input with four conditional branches already.
- **D-4: refresh the test engine** rather than fake the CLI output, so AC-3 proves the real command.
  DC-0012 needs the refreshed copy too.

- **Changed during implementation (review):** blocking a ticket keeps its `awaiting`, so both buttons
  and the main process now check *blocked* as well, for **Approve…** too. A refused request keeps the
  typed feedback.
- **Changed during implementation:** `ConfigService.test.ts` compared a file time exactly, which fails at
  random on Linux and made `spec verify` fail. It now rounds to the millisecond.

## Risks & Mitigations

- *The refreshed engine changes other tests.* It is the first task, on its own, and its snapshot diff
  is reviewed line by line.
- *The badge gets too wide for the table.* It does not wrap; the stage column grows.
- *The ticket is answered elsewhere while the dialog is open.* The main process checks `awaiting`
  again before it runs the command, and the CLI checks once more.

## Test Strategy

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | renderer | `TicketActions.test.tsx` "request changes is offered only while awaiting" | Button present when awaiting; absent for not awaiting, blocked and archived |
| AC-2 | renderer | `TicketActions.test.tsx` "request changes needs feedback and sends one action" | Confirm disabled for empty and blank text; one `run` call with the text |
| AC-3 | main, real CLI | `SpecTicketsService.actions.test.ts` "request-changes sends the stage back with the feedback" | `awaiting` empty, approvals unchanged, `changesRequested` equal to the text and the git user |
| AC-4 | main, real CLI | `SpecTicketsService.actions.test.ts` "request-changes refuses without writing" | Not awaiting, blocked, no git user, empty feedback: reason returned, `ticket.md` byte-identical |
| AC-5 | renderer | `StageBadge.test.tsx`, `TicketTable.test.tsx`, `TicketSwitcher.test.tsx`, `TicketDetail.test.tsx` | Text and style for awaiting and for blocked in each place |
| AC-6 | renderer + main | `StageBadge.test.tsx`, `TicketDetail.test.tsx`, `SpecTicketsService.test.ts` "tickets without the newer fields load" | Badge and feedback shown; absent field loads as `null` |
| AC-7 | renderer | `DocumentEditor.guards.test.tsx` "Request changes waits for unsaved edits" | Disabled while the editor is dirty |
| AC-8 | renderer | `signals.test.ts` | Level *attention* |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | Only workflow terms; the fixture engine keeps its existing allowance in the neutrality guard |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No infrastructure view; the action writes a ticket through the CLI, after a dialog |
| P-03 | The renderer reaches the system only through preload IPC | comply | Existing `specTickets:run` channel; no Node import in the renderer |
| P-04 | External commands run without a shell, with validated arguments | comply | `execFile` argument list; id checked by pattern, feedback is one argument, never a shell string |
| P-05 | IPC handlers resolve to typed results and never throw | comply | Refusals are returned as results, not thrown |
| P-06 | Settings and contracts evolve compatibly | comply | New fields optional; older engines load |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Test Strategy table; tests come first in the plan |
| P-08 | Simplicity and dependencies | comply | No dependency; one small dialog component |
| P-09 | Documentation follows behaviour | comply | `spec/03-views.md`, `spec/04-data-model.md`, README checked |

## Knowledge Base Updates

- `spec/03-views.md`: Spec Tickets (badge states, feedback, action table) and Dashboard (signal levels).
- `spec/04-data-model.md`: the `changes_requested*` front-matter keys.
- README: only if its Spec Tickets text lists the actions.
