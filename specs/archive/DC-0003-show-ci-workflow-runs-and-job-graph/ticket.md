---
id: DC-0003
title: Show CI workflow runs and job graph
type: feature
status: done
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: [proposal]
owner: Toni Badertscher
created: 2026-12-05
blocked_from:
blocked_reason:
---

# DC-0003 — Show CI workflow runs and job graph

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

developer-cockpit has some source control features for managing git and branches. Add something that gives information about git actions & builds, maybe with some graph that displays the tasks and progress.

## Log

- 2026-12-05 created
- 2026-12-05 06:30 — autopilot on
- 2026-12-05 06:31 — proposal gate passed; awaiting human approval
- 2026-12-05 06:33 — proposal approved by Toni Badertscher
- 2026-12-05 06:33 — proposal → design
- 2026-12-05 06:35 — design → plan
- 2026-12-05 06:36 — plan → implement
- 2026-12-05 06:54 — verify run: pass
- 2026-12-05 06:54 — implement → verify
- 2026-12-05 06:58 — verify run: pass
- 2026-12-05 06:59 — reopened at implement: spec-reviewer: Current-branch filter uses a stale branch (major); AC-4 detail refetch untested (major); minors: overlapping requests on select/filter, detail rate_limited not pausing, branch regex too strict, misleading Connection lost banner, stale auth label, 03-features doc drift, Git Overview badge load untested
- 2026-12-05 07:05 — verify run: pass
- 2026-12-05 07:05 — implement → verify
- 2026-12-05 07:06 — autopilot switched off: no progress after 2 continuation prompts at stage verify
- 2026-12-05 07:09 — verify run: pass
- 2026-12-05 07:09 — verify → done
- 2026-12-05 07:09 — autopilot off
- 2026-12-05 07:39 — archived
