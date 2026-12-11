---
id: DC-0009
title: Wire up or remove the inert settings
type: fix
status: proposal
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: []
owner: Toni Badertscher
created: 2026-12-11
blocked_from:
blocked_reason:
---

# DC-0009 — Wire up or remove the inert settings

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

Six personal settings are saved and editable in Settings but have no effect: general.fontSize, scm.autoFetch, scm.fetchIntervalSeconds, knowledgeBase.fileExtensions, knowledgeBase.excludePatterns and specs.autoGenerate. Make each one do what Settings says, or remove it from Settings and the config shape compatibly, and update spec/03-views.md and spec/04-data-model.md. Follow-up from DC-0004.

## Log

- 2026-12-11 created
