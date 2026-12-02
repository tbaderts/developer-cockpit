---
id: DC-0001
title: Show per-bundle knowledge base health
type: feature
status: done
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: [proposal]
owner: Toni Badertscher
created: 2026-12-01
blocked_from:
blocked_reason:
---

# DC-0001 — Show per-bundle knowledge base health

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

developer-cockpit knowledge base has a health check feature. it should show a per bundle statistics and let me select the bundle or folder. also, it shows an error and a ton of warnings that I'm not sure how to fix

## Log

- 2026-12-01 created
- 2026-12-01 19:33 — autopilot on
- 2026-12-01 19:35 — proposal gate passed; awaiting human approval
- 2026-12-01 19:40 — proposal approved by Toni Badertscher
- 2026-12-01 19:40 — proposal → design
- 2026-12-01 19:42 — design → plan
- 2026-12-01 19:42 — plan → implement
- 2026-12-01 19:51 — verify run: fail
- 2026-12-01 19:53 — verify run: pass
- 2026-12-01 19:53 — implement → verify
- 2026-12-01 19:53 — reopened at implement: Independent review: stale-response guard untested and keyed only by scope; old scope stats shown briefly after a scope change; findings subfolder/root filter and the IPC error path untested
- 2026-12-01 19:56 — verify run: pass
- 2026-12-01 19:56 — implement → verify
- 2026-12-01 19:57 — verify → done
- 2026-12-01 19:57 — autopilot off
- 2026-12-01 19:58 — archived
- 2026-12-01 19:58 — archived
- 2026-12-02 11:41 — archived
