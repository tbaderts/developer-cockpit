---
id: DC-0002
title: Switch workspace without restarting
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

# DC-0002 — Switch workspace without restarting

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

switching workspace should not restart or exit the cockpit (in dev it currently kills npm run dev); it would be nicer to switch without restarting

## Log

- 2026-12-01 created
- 2026-12-01 19:59 — autopilot on
- 2026-12-01 20:00 — proposal gate passed; awaiting human approval
- 2026-12-01 20:00 — proposal approved by Toni Badertscher
- 2026-12-01 20:00 — proposal → design
- 2026-12-01 20:01 — design → plan
- 2026-12-01 20:02 — plan → implement
- 2026-12-01 20:08 — verify run: pass
- 2026-12-01 20:08 — implement → verify
- 2026-12-02 11:29 — verify run: pass
- 2026-12-02 11:29 — reopened at implement: Review: AI assistant tool caches keep the old workspace KB after a switch (AC-5); real switch step list untested (AC-4)
- 2026-12-02 11:33 — verify run: pass
- 2026-12-02 11:33 — implement → verify
- 2026-12-02 11:34 — autopilot switched off: no progress after 2 continuation prompts at stage verify
- 2026-12-02 11:35 — verify → done
- 2026-12-02 11:35 — autopilot off
- 2026-12-02 11:38 — archived
