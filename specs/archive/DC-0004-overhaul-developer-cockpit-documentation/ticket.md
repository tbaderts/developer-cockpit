---
id: DC-0004
title: Overhaul developer-cockpit documentation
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

# DC-0004 — Overhaul developer-cockpit documentation

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

developer-cockpit documentation needs the same cleanup the OMS got in OMS SPEC-0117. README.md is what people see on GitHub: give it a professional look with vector graphics (SVG) for the architecture and the main views. Describe its purpose, architecture, core features, how to run and build it, and how cockpit.yaml configures it for a workspace. Review the spec/ design series (01-vision to 11-storyboards): bring what is still accurate up to date with the code, and delete or fold in what is outdated or superseded. Remove leftovers from the move out of the OMS repository, and anything that no longer matches the code. Check the structure in CI, as OMS tools/docs-check does.

## Log

- 2026-12-11 created
- 2026-12-11 10:48 — autopilot on
- 2026-12-11 10:49 — proposal gate passed; awaiting human approval
- 2026-12-11 10:51 — proposal approved by Toni Badertscher
- 2026-12-11 10:51 — proposal → design
- 2026-12-11 10:53 — design → plan
- 2026-12-11 10:56 — plan → implement
- 2026-12-11 11:17 — verify run: pass
- 2026-12-11 11:17 — implement → verify
- 2026-12-11 11:20 — verify run: pass
- 2026-12-11 11:21 — autopilot switched off: no progress after 2 continuation prompts at stage verify
- 2026-12-11 11:26 — verify run: pass
- 2026-12-11 11:27 — verify → done
- 2026-12-11 11:27 — autopilot off
- 2026-12-24 13:56 — archived
