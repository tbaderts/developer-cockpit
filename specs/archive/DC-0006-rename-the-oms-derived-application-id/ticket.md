---
id: DC-0006
title: Rename the OMS-derived application id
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

# DC-0006 — Rename the OMS-derived application id

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

electron-builder.yml still has appId com.oms.developer-cockpit, a leftover from the move out of the OMS repository. Give the app a project-neutral id, and handle what the change affects for installed copies (where settings live, upgrades over an existing install). Follow-up from DC-0004.

## Log

- 2026-12-11 created
- 2026-12-11 12:02 — autopilot on
- 2026-12-11 12:03 — proposal gate passed; awaiting human approval
- 2026-12-11 12:04 — proposal approved by Toni Badertscher
- 2026-12-11 12:04 — proposal → design
- 2026-12-11 12:04 — design → plan
- 2026-12-11 12:04 — plan → implement
- 2026-12-11 12:08 — verify run: pass
- 2026-12-11 12:08 — implement → verify
- 2026-12-11 12:11 — verify → done
- 2026-12-11 12:11 — autopilot off
- 2026-12-24 13:56 — archived
