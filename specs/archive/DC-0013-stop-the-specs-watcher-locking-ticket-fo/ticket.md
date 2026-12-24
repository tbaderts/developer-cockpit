---
id: DC-0013
title: Stop the specs watcher locking ticket folders
type: fix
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

# DC-0013 — Stop the specs watcher locking ticket folders

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

spec archive and spec withdraw fail with EPERM on Windows while the cockpit is running, because it watches specs/ and holds the ticket folders open, so the cockpit has to be closed first (all 63 archives failed on 2026-12-01 with the cockpit open). Archive and withdraw succeed while the cockpit is open, and the ticket views still refresh live.

## Log

- 2026-12-17 created
- 2026-12-24 12:06 — proposal gate passed; awaiting human approval
- 2026-12-24 12:08 — proposal approved by Toni Badertscher
- 2026-12-24 12:08 — proposal → design
- 2026-12-24 12:10 — design gate passed; awaiting human approval
- 2026-12-24 12:13 — design approved by Toni Badertscher
- 2026-12-24 12:13 — design → plan
- 2026-12-24 12:21 — plan → implement
- 2026-12-24 12:50 — verify run: pass
- 2026-12-24 12:55 — implement → verify
- 2026-12-24 13:08 — verify run: pass
- 2026-12-24 13:15 — verify → done
- 2026-12-24 13:56 — archived
