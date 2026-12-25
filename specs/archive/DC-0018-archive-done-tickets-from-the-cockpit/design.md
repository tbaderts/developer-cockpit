# Design — DC-0018: Archive done tickets from the cockpit

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `src/renderer/views/spec-tickets/TicketActions.tsx` renders the action buttons. Each sends one
  `SpecAction` through the store. For an archived ticket it shows only "Archived tickets are read-only."
- `run` in `src/renderer/stores/specTickets.ts` sends the action over the existing
  `specTickets:run` channel, stores the result, then re-reads the list and the open ticket. `refresh`
  clears the selection when the open ticket is no longer listed. After a successful `withdraw`, `run`
  therefore sets `showArchived: true` first.
- `SpecTicketsService.runAction` (`src/main/services/`) checks the kind against `ACTION_KINDS`, checks
  the id with `assertId`, and `toArgs` builds the argument list for `SpecCli`.
- `cmdArchive` in `specs/tools/spec.mjs` refuses a ticket that is not `done`. `moveToArchive` renames
  the folder first and writes afterwards, so a failed move changes nothing (SPEC-0162).

Closest examples: **Withdraw…** for the action and for what happens afterwards, and
`ApproveDialog.tsx` for a confirmation without input. Read: `spec/03-views.md` (Spec Tickets).

## Approach

One more `SpecAction` kind, passed through the existing path:

`TicketActions` → `ArchiveDialog` → store `run({ kind: 'archive', id })` → `specTickets:run` →
`SpecTicketsService.toArgs` → `spec.mjs archive <id>`

| File | Change |
|---|---|
| `src/shared/types/specTickets.ts` | `SpecAction` gains the `archive` kind |
| `src/main/services/SpecTicketsService.ts` | `'archive'` in `ACTION_KINDS`; `toArgs` returns `['archive', a.id]` |
| `src/renderer/stores/specTickets.ts` | the `showArchived: true` step after a successful `withdraw` also applies to `archive` |
| `src/renderer/views/spec-tickets/ArchiveDialog.tsx` | new; the confirmation, a sibling of `ApproveDialog` |
| `src/renderer/views/spec-tickets/TicketActions.tsx` | prompt `'archive'`; the button **Archive…** when `done`, disabled while an action runs |

The archived early return in `TicketActions` already hides every action of an archived ticket, so
`status === 'done'` is the whole condition for the button.

Dialog text: title "Archive DC-0001"; "Archive DC-0001 — <title>?"; "The ticket's folder moves to
specs/archive and becomes read-only. Its verify logs are deleted. The cockpit cannot undo this.";
buttons **Cancel** and **Archive ticket**.

## Contract Changes

Additive, in `src/shared/types/specTickets.ts`:

```ts
export type SpecAction =
  // … existing kinds
  | { kind: 'archive'; id: string };
```

No new IPC channel, and `SpecActionResult` is unchanged.

## Data & Persistence

None in the cockpit. The spec CLI moves the folder and writes `ticket.md`.

## Events & Messaging

None. The watcher already emits `specs:tickets-changed` for `specs/changes` and `specs/archive`. Its
re-read may overlap the one `run` starts; the store already applies only the newest answer.

## Domain, State & Orchestration

No new state; the ticket keeps the status `done` and becomes `archived`. The CLI decides:

| Case | Outcome |
|---|---|
| `done` | exit 0, folder moved |
| Not `done`, e.g. reopened in a terminal meanwhile | non-zero exit, "only done tickets can be archived" |
| Already archived or unknown id | non-zero exit with the CLI's message |
| Folder cannot be moved | non-zero exit, "nothing was changed" |
| Malformed id | `assertId` throws before the CLI starts, as for every action |

## Alternatives & Decisions

- **Let the CLI decide whether a ticket may be archived.** Rejected: a check of the status in the
  service first, as `approve` does. `approve` needs it to find the stage and the git user; here it
  would repeat the CLI's rule and cost another slow `spec status`.
- **A small `ArchiveDialog` component.** Rejected: extending the shared note/block/reopen/withdraw
  dialog, which is built around a text field that archiving does not need.
- **Keep the ticket open by switching *Show archived* on, as for `withdraw`.** Rejected: closing the
  ticket, which also hides the result. Approved with the proposal.
- No new dependency.

## Risks & Mitigations

- **Archived by mistake.** The button exists only for `done` tickets, and the dialog says what happens.
- **The ticket changes between the click and the command.** The CLI reads it again and refuses.
- **The folder is held open on Windows.** The cockpit's watcher holds no handle in ticket folders
  (DC-0013), and a failed move changes nothing.
- **An empty folder of the same name in `specs/archive`.** On Linux the rename replaces it; nothing is
  lost. The refusal in AC-4 is tested with a folder that has content.
- **Other tickets are being implemented in the same working tree.** This ticket touches only the files
  above, their tests and `spec/03-views.md`, in small edits.

## Test Strategy

| AC | Level | Test (file › name) | What it asserts |
|---|---|---|---|
| AC-1 | renderer unit | `test/renderer/TicketActions.test.tsx` › `archive is offered only for a done ticket` | Present for `done`; absent for every other stage, `blocked`, `withdrawn` and archived `done` |
| AC-2 | renderer unit | `test/renderer/TicketActions.test.tsx` › `archive needs confirmation and sends one action` | The dialog shows id and title and nothing is sent; Cancel sends nothing; confirming sends exactly `{ kind: 'archive', id }` once |
| AC-3 | main, real spec CLI on a temporary workspace | `test/main/SpecTicketsService.actions.test.ts` › `archive moves a done ticket to the archive` | Exit 0; folder moved; `listTickets(true)` reports it archived |
| AC-4 | main, real spec CLI on a temporary workspace | `test/main/SpecTicketsService.actions.test.ts` › `archive is refused without changing the ticket` | Not `done`, and name taken in the archive: non-zero exit, reason, every file in the folder unchanged; malformed id: rejects and the CLI is not run |
| AC-5 | renderer unit | `test/renderer/specTickets-store.test.ts` › `keeps an archived ticket open by showing archived tickets`; `test/renderer/TicketActions.test.tsx` › `an archived ticket turns read-only after archiving` | Selection kept, detail archived, `showArchived` on; after confirming, the read-only text replaces the buttons |
| AC-6 | renderer unit | `test/renderer/specTickets-store.test.ts` › `a refused archive leaves the ticket as it was`; `test/renderer/TicketActions.test.tsx` › `shows why an archive was refused` | Selection, `done` and `showArchived` unchanged; exit code and message shown |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | No project names in `src/`; the spec CLI's path stays configurable |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | Tickets are project files changed through the spec CLI, not an external system; the action is confirmed anyway |
| P-03 | The renderer reaches the system only through preload IPC | comply | Uses the existing `window.cockpit.specTickets.run` |
| P-04 | External commands run without a shell, with validated arguments | comply | `SpecCli` with an argument list; the id is checked by `assertId` |
| P-05 | IPC handlers resolve to typed results and never throw | comply | CLI refusals resolve to `SpecActionResult`. A malformed id rejects, as for every existing action; the UI cannot send one and the store shows such an error |
| P-06 | Settings and contracts evolve compatibly | comply | One additive action kind; no settings |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | Tests above are written before the code |
| P-08 | Simplicity and dependencies | comply | Follows Withdraw and Approve; no dependency |
| P-09 | Documentation follows behaviour | comply | `spec/03-views.md` updated; the README's Spec Tickets row says "actions" without listing them, so it stays correct |

## Knowledge Base Updates

- `spec/03-views.md`, Workflow actions: a table row for **Archive…**, and the sentence that
  `spec verify` and `spec archive` stay in the terminal now names only `spec verify`.
- README: none. It does not list the individual actions.
