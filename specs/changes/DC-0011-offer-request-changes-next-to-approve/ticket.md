---
id: DC-0011
title: Offer request changes next to Approve
type: feature
status: proposal
awaiting:
autopilot: false
modules: [developer-cockpit]
approvals: []
owner: Toni Badertscher
created: 2026-12-17
blocked_from:
blocked_reason:
---

# DC-0011 — Offer request changes next to Approve

<!-- This file belongs to the requester and the spec CLI. Agents change state only through
     `node specs/tools/spec.mjs …`; the hooks block direct edits. -->

## Goal

Design review shows as blocked, which is a bit misleading; it would be better to ask for approval, like on the proposal. Once the engine stops designs as awaiting approval and has a request-changes command (oms SPEC-0153), the Spec Tickets view offers Request changes with a feedback text next to Approve, and the ticket views show which stage awaits approval instead of a red blocked badge.

## Log

- 2026-12-17 created
