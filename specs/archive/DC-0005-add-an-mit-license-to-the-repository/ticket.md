---
id: DC-0005
title: Add an MIT license to the repository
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

# DC-0005 — Add an MIT license to the repository

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

we need to add licensing information for oms, knowledge-server & developer-cockpit repos. I would like to use a very open, permissive license such as MIT

## Log

- 2026-12-11 created
- 2026-12-11 11:44 — autopilot on
- 2026-12-11 11:45 — proposal gate passed; awaiting human approval
- 2026-12-11 11:47 — proposal approved by Toni Badertscher
- 2026-12-11 11:47 — proposal → design
- 2026-12-11 11:48 — design → plan
- 2026-12-11 11:48 — plan → implement
- 2026-12-11 11:53 — verify run: pass
- 2026-12-11 11:53 — implement → verify
- 2026-12-11 11:55 — reopened at implement: Review: the missing-License-section fixture test only matches LF line endings and would fail on Windows CI with CRLF checkout; also assert exit 1 for each case and revert unrelated config reformatting
- 2026-12-11 11:56 — implement → verify
- 2026-12-11 11:58 — verify run: pass
- 2026-12-11 11:59 — verify → done
- 2026-12-11 11:59 — autopilot off
- 2026-12-24 13:56 — archived
