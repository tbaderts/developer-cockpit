# Proposal — DC-0011: Offer request changes next to Approve

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

A stage that awaits approval can be answered in the cockpit in one way only: **Approve…**. A
requester who wants something revised has to use a terminal, or misuse **Block…** or **Note…**.
Design reviews used to arrive as *blocked* tickets for the same reason, with a red badge that
suggests something is wrong when a review is simply due.

The engine side is done (oms SPEC-0153) and installed here:

- designs stop as *awaiting approval*, like proposals (`specs/config.json` → `approvals.design`);
- `spec request-changes <id> "<feedback>"` sends an awaiting stage back to its author;
- `list --json` and `status --json` carry `changesRequested` (`stage`, `feedback`, `by`) until the
  stage is submitted again.

The cockpit uses none of the last two. `SpecTicketsService` has no such action and drops the
field, so a ticket that was sent back looks like any ticket in progress. The stage badge, shown in
the Dashboard table, the ticket switcher and the ticket header, reads `design` whether the design
is being written or waits for the reviewer; the table adds only an hourglass with a tooltip, the
switcher nothing. If we do nothing, the review loop stays half in the terminal.

## What Changes

- **Request changes…** appears next to **Approve…** while a stage awaits approval. It opens a dialog
  with a multi-line feedback field (required) and runs
  `request-changes <id> "<feedback>" --by <git user.name>`.
- The stage badge of an awaiting ticket reads **<stage> · awaiting approval** in amber, in the
  Dashboard table, the ticket switcher and the ticket header. Red stays reserved for *blocked*.
- After changes were requested, and until the stage is submitted again, the badge reads
  **<stage> · changes requested**, and the ticket header shows the feedback and who gave it.
- The Activity feed and toasts treat a "changes requested" log entry as *attention*.

## Scope

### In scope

- The action (main process and dialog), the badge states, the feedback in the ticket header, the
  signal level, and the documentation of these.

### Out of scope

- Changing the engine: it already has the command and the fields.
- Requesting changes on a stage that is already approved. That is **Reopen…**.
- Comments on individual lines of a document.
- New Dashboard tiles or stage filters. *Awaiting approval* already counts these tickets, and a
  ticket that was sent back counts as in progress.
- Turning existing blocked tickets into awaiting ones; a blocked ticket keeps its red badge.

## Acceptance Criteria

- **AC-1** — Given a ticket awaiting approval of `design`, when its actions are shown, then
  **Request changes…** is offered next to **Approve…**. Given a ticket that is not awaiting
  approval, is blocked or is archived, when its actions are shown, then it is not offered.
- **AC-2** — Given the Request changes dialog, when the feedback is empty or only whitespace, then
  the confirm button is disabled. When feedback is entered and confirmed, then exactly one
  `request-changes` action with that text is sent for that ticket.
- **AC-3** — Given an awaiting ticket and the feedback `--split AC-2; $(x) "quoted"`, when the action
  runs in the main process, then the ticket is no longer awaiting, its approvals are unchanged, and
  its `changesRequested` holds that text unchanged and the git user as `by`.
- **AC-4** — Given a ticket that is not awaiting approval, a repository without a git user, or
  empty feedback, when the action reaches the main process, then the ticket's files are unchanged
  and the caller gets the reason.
- **AC-5** — Given a ticket awaiting approval of `design`, when it is shown in the Dashboard table,
  the ticket switcher and the ticket header, then its badge names `design` and *awaiting approval*
  and does not use the destructive (red) style. Given a blocked ticket, then its badge still reads
  *blocked* in that style.
- **AC-6** — Given a ticket with `changesRequested`, when it is shown, then its badge reads *changes
  requested* with the stage, and the ticket header shows the feedback and its author. Given CLI
  output without the field (an older engine), then the ticket loads and shows neither.
- **AC-7** — Given unsaved edits in the ticket's document, when the actions are shown, then
  **Request changes…** is disabled, as **Approve…** is.
- **AC-8** — Given a new log entry `changes requested on design by …`, when the signals are
  collected, then it has the level *attention*.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None. IPC types: `SpecAction` gains a `request-changes` kind, `SpecTicketSummary` an optional `changesRequested`. |
| Data (tables, migrations) | None in the cockpit; `ticket.md` is written by the spec CLI only |
| Events / Kafka topics | None |
| Consumers (oms-ui, downstream) | None. Repositories whose engine predates SPEC-0153 keep working; there the CLI's own error is shown if the action is used. |
| Knowledge base | `spec/03-views.md` (Spec Tickets, Dashboard), `spec/04-data-model.md` (front matter), README if its Spec Tickets text names the actions |

## Open Questions

- [resolved] Is the ticket "blocked" anywhere for a design review? → No longer: the engine reports
  `awaiting: design`. The cockpit's part is to make that state visible in the badge itself.
- [resolved] Should the feedback keep its line breaks? → Assumption: no. The engine stores it on one
  line; the dialog accepts several lines and says that they are joined.
- [resolved] Who is recorded as requester? → Assumption: the git user, as for Approve, and the
  action is refused when none is set.
