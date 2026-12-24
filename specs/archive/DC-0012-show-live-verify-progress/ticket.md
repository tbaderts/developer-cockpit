---
id: DC-0012
title: Show live verify progress
type: feature
status: done
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: [proposal, design]
owner: Toni Badertscher
created: 2026-12-17
blocked_from:
blocked_reason:
---

# DC-0012 — Show live verify progress

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

Verification often takes long and I do not see any status or feedback on where it is. Show in the ticket detail and the ticket table the live verify status that the engine writes (oms SPEC-0154): the current step, the command that is running and its position, the elapsed time against the expected duration, whether the run is queued, and the tail of the running log.

## Log

- 2026-12-17 created
- 2026-12-24 12:06 — proposal gate passed; awaiting human approval
- 2026-12-24 12:08 — proposal approved by Toni Badertscher
- 2026-12-24 12:08 — proposal → design
- 2026-12-24 12:10 — design gate passed; awaiting human approval
- 2026-12-24 12:13 — design approved by Toni Badertscher
- 2026-12-24 12:13 — design → plan
- 2026-12-24 12:21 — plan → implement
- 2026-12-24 12:55 — verify run: pass
- 2026-12-24 12:55 — implement → verify
- 2026-12-24 12:58 — reopened at implement: Review: the detail guard drops good answers while newer reads are pending
- 2026-12-24 13:03 — verify run: pass
- 2026-12-24 13:09 — implement → verify
- 2026-12-24 13:09 — verify → done
- 2026-12-24 13:56 — archived
