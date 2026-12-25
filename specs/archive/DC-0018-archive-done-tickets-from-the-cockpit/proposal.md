# Proposal — DC-0018: Archive done tickets from the cockpit

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

A ticket that reaches `done` stays among the active tickets until it is archived, and the cockpit
cannot archive it. The requester has to open a terminal and run `spec archive <id>`, although the
steps around it (advance, approve, request changes, withdraw) are buttons on the ticket. An open
`done` ticket today offers only **Reopen…**, **Note…** and the autopilot switch, next to a disabled
**Advance**. `spec/03-views.md` records the gap: "`spec verify` and `spec archive` stay in the
terminal for now".

The spec CLI already does the work: `spec archive <id>` accepts only `done` tickets, moves the folder
to `specs/archive/`, and changes nothing when the move fails (SPEC-0162). If we do nothing, finished
tickets pile up in the active list, the *Done* tile and the donut until somebody uses a terminal.

## What Changes

- A `done` ticket that is not archived offers **Archive…** among its actions in the Spec Tickets view.
- **Archive…** asks for confirmation, naming the ticket and saying that its folder moves to
  `specs/archive` and that it becomes read-only. Confirming runs `spec archive <id>`.
- After a successful archive the ticket stays open, read-only and with the badge *archived*, and
  *Show archived* is switched on. This is what **Withdraw…** does today.
- When the CLI refuses, the ticket stays as it was and the CLI's message is shown under the actions.

## Scope

### In scope

- The action (main process, store and confirmation) for one ticket at a time.
- The documentation of the action.

### Out of scope

- Archiving several tickets at once, or a button in the rows of the Dashboard table. The *Done* tile
  already lists the done tickets, and a row opens the ticket with its **Archive…** button.
- Undoing an archive; the spec CLI has no command for it.
- The rest of the `spec-archive` skill: checking the documentation, creating follow-up tickets and
  drafting the commit message. Nothing is committed.
- Changes to the spec CLI, and running `spec verify` from the cockpit.

## Acceptance Criteria

- **AC-1** — Given a ticket that is `done` and not archived, when its actions are shown, then
  **Archive…** is offered. Given a ticket at any other stage, blocked, withdrawn or already archived,
  when its actions are shown, then it is not offered.
- **AC-2** — Given a `done` ticket, when **Archive…** is clicked, then a confirmation names the
  ticket's id and title and no action has been sent. When it is cancelled, then no action is sent.
  When it is confirmed, then exactly one `archive` action for that ticket is sent.
- **AC-3** — Given a `done` ticket in a workspace, when the `archive` action runs in the main process,
  then the result has exit code 0, the ticket's folder is in `specs/archive` and no longer in
  `specs/changes`, and the ticket is listed as archived.
- **AC-4** — Given a ticket that is not `done`, or a `done` ticket whose folder name already exists in
  `specs/archive`, when the `archive` action reaches the main process, then the result has a non-zero
  exit code and the reason, and the files in the ticket's folder are unchanged. Given a malformed
  ticket id, then the spec CLI is not started.
- **AC-5** — Given an open `done` ticket and *Show archived* off, when it is archived successfully,
  then the ticket stays selected, is shown as archived and read-only, and *Show archived* is on.
- **AC-6** — Given an open `done` ticket, when the archive is refused, then the ticket stays selected
  and `done`, *Show archived* is unchanged, and the exit code and the CLI's message are shown.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None. IPC types: `SpecAction` gains an `archive` kind (additive). |
| Data (tables, migrations) | None in the cockpit. The spec CLI moves the ticket folder, keeps the documents and `evidence/last-run.json`, and deletes the verify logs. |
| Events / Kafka topics | None. The existing `specs:tickets-changed` event already covers the move. |
| Consumers (oms-ui, downstream) | None. The `archive` command is already part of the spec CLI. |
| Knowledge base | `spec/03-views.md` (Spec Tickets actions, and the sentence that archive stays in the terminal); README where it describes the Spec Tickets actions |

## Open Questions

- [resolved] Where does the button go? → Assumption: with the ticket's other actions in the Spec
  Tickets view, not in the Dashboard table. A row button can be added later.
- [resolved] Is a confirmation needed? → Assumption: yes. The cockpit cannot undo an archive, and the
  verify logs are deleted.
- [resolved] Does the ticket stay open afterwards? → Assumption: yes, as after **Withdraw…**, so that
  the result is visible. The cost is that *Show archived* is then on until it is switched off.
