---
id: DC-0020
title: Remove Prometheus from the Monitoring view
type: refactor
status: done
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: [proposal, design]
owner: Toni Badertscher
created: 2026-12-25
blocked_from:
blocked_reason:
---

# DC-0020 — Remove Prometheus from the Monitoring view

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

remove all the prometheus stuff from everywhere, including developer-cockpit monitoring tab

## Log

- 2026-12-25 created
- 2026-12-25 13:01 — proposal gate passed; awaiting human approval
- 2026-12-25 14:50 — proposal approved by Toni Badertscher
- 2026-12-25 14:50 — proposal → design
- 2026-12-26 18:19 — design gate passed; awaiting human approval (policy exceptions: P-06)
- 2026-12-26 18:27 — design approved by Toni Badertscher
- 2026-12-26 18:27 — design → plan
- 2026-12-26 18:29 — plan → implement
- 2026-12-26 18:34 — implement → verify
- 2026-12-26 18:55 — verify run: fail
- 2026-12-26 19:06 — verify run: fail
- 2026-12-27 07:33 — verify run: fail
- 2026-12-27 07:41 — verify run: pass
- 2026-12-27 07:48 — verify run: pass
- 2026-12-27 07:48 — verify → done
- 2026-12-27 14:08 — archived
