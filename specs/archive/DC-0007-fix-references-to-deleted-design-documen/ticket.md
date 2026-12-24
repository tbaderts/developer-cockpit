---
id: DC-0007
title: Fix references to deleted design documents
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

# DC-0007 — Fix references to deleted design documents

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

DC-0004 replaced the old spec/ series, but src/main/services/ci/CiProvider.ts still refers to spec/08-extension-points.md §1.1. Point it at the current document (spec/02-architecture.md) and make sure no source comment refers to a spec/ file that no longer exists. The same stale reference in the engine-installed specs/README.md (spec/03-features.md §1) is fixed in the engine's source in oms. Follow-up from DC-0004.

## Log

- 2026-12-11 created
- 2026-12-11 12:14 — autopilot on
- 2026-12-11 12:15 — proposal gate passed; awaiting human approval
- 2026-12-11 12:22 — proposal approved by Toni Badertscher
- 2026-12-11 12:22 — proposal → design
- 2026-12-11 12:23 — design → plan
- 2026-12-11 12:23 — plan → implement
- 2026-12-11 12:26 — verify run: pass
- 2026-12-11 12:26 — implement → verify
- 2026-12-11 12:32 — verify run: pass
- 2026-12-11 12:32 — verify → done
- 2026-12-11 12:32 — autopilot off
- 2026-12-24 13:56 — archived
