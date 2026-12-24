---
id: DC-0010
title: Neutralise OMS sample data in tests
type: chore
status: done
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: [proposal]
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
- 2026-12-11 14:36 — autopilot on
- 2026-12-11 14:38 — proposal gate passed; awaiting human approval
- 2026-12-11 14:38 — proposal approved by Toni Badertscher
- 2026-12-11 14:38 — proposal → design
- 2026-12-11 14:40 — design → plan
- 2026-12-11 14:41 — plan → implement
- 2026-12-11 14:58 — verify run: pass
- 2026-12-11 14:58 — implement → verify
- 2026-12-11 15:02 — reopened at design: Review: trading-domain sample data the term list misses (buy-gold storyboard routed to market, UNACK/LIVE/FILLED/PendingCancel states, exchange, Blotter, spot FX trade, FIX gateways). Widen the mapping and DOMAIN_TERM.
- 2026-12-11 15:03 — design → plan
- 2026-12-11 15:03 — plan → implement
- 2026-12-11 15:16 — verify run: pass
- 2026-12-11 15:17 — implement → verify
- 2026-12-11 15:23 — verify run: pass
- 2026-12-11 15:23 — verify → done
- 2026-12-11 15:23 — autopilot off
- 2026-12-24 13:56 — archived
