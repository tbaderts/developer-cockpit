---
id: DC-0010
title: Neutralise OMS sample data in tests
type: chore
status: proposal
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: []
owner: Toni Badertscher
created: 2026-12-11
blocked_from:
blocked_reason:
---

# DC-0010 — Neutralise OMS sample data in tests

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

Test fixtures and e2e seeds still use sample data from the OMS (order management names, components and paths). Replace it with project-neutral sample data, so the repository has no OMS leftovers outside the intended history pointers. Follow-up from DC-0004.

## Log

- 2026-12-11 created
