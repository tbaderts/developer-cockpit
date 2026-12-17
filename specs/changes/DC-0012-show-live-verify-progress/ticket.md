---
id: DC-0012
title: Show live verify progress
type: feature
status: proposal
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: []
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
