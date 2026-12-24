---
id: DC-0008
title: Send or remove the unused event types
type: refactor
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

# DC-0008 — Send or remove the unused event types

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

config:changed, kb:updated and git:changed are declared event types that nothing sends, although some views listen for them. Either send them when the configuration, the knowledge base or the Git state changes, so the views refresh, or remove them and the listeners, and update spec/02-architecture.md to match. Follow-up from DC-0004.

## Log

- 2026-12-11 created
- 2026-12-11 13:50 — autopilot on
- 2026-12-11 13:50 — proposal gate passed; awaiting human approval
- 2026-12-11 13:51 — proposal approved by Toni Badertscher
- 2026-12-11 13:51 — proposal → design
- 2026-12-11 13:52 — design → plan
- 2026-12-11 13:52 — plan → implement
- 2026-12-11 13:55 — verify run: pass
- 2026-12-11 13:56 — implement → verify
- 2026-12-11 13:59 — verify run: pass
- 2026-12-11 14:00 — verify → done
- 2026-12-11 14:00 — autopilot off
- 2026-12-24 13:56 — archived
