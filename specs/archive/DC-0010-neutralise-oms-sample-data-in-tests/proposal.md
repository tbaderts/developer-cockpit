# Proposal — DC-0010: Neutralise OMS sample data in tests

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The cockpit was built inside the OMS (order management system) repository. `src/` and the
packaging files are now checked for OMS names (`test/main/noProjectSpecifics.test.ts`, DC-0006).
The tests, the e2e seeds and the test fixtures are not checked, and they still carry OMS sample
data. A scan with the same pattern on 2026-12-11 found about 400 lines naming OMS in 71 files under
`test/`, `e2e/` and `scripts/`. On top of those, many lines use order-management domain terms:
- venues and traders;
- `OrderCreateCmd`, `OrderAcceptCmd`, `OrderMessage`;
- the order lifecycle, order state and order capture;
- the outbox;
- "time to ack p99".

They fall into five groups:

1. **Sample names in unit tests and fixtures.** Examples: `oms-knowledge-base`, `oms-core`,
   `oms-contracts`, and container names such as `oms-core-1` in the Docker tests. Paths such as
   `wiki-src/oms-core/…`, and storyboards such as `order-lifecycle` with venue and trader lanes.
2. **The spec-toolkit fixture** (`test/fixtures/spec-toolkit/`). This snapshot of the workflow
   toolkit, which the spec-ticket tests run against, still has OMS modules, policies and rules in
   its `config.json`, `policies/` and `templates/`. The CLI snapshots in
   `test/main/__snapshots__/spec-cli/` echo them (`modules: oms-knowledge-base`).
3. **Tests that read the host OMS repository.** They only run when the cockpit sits inside the OMS
   repository, and they check that repository's own content:
   - `test/main/omsSampleConfig.test.ts`: the host `cockpit.yaml` with its "Orders by state"
     tiles;
   - `hostHas('oms-knowledge-base' | 'oms-contracts' | 'oms-knowledge-base/storyboards')` tests in
     `checkStoryboards`, `KbService`, `LinkIndexService`, `RequirementsService`,
     `SpecsService.contracts` and `svgSafety`.

   In this standalone repository they are always skipped, so they test nothing here.
4. **The e2e storyboard seeds** (`e2e/storyboard-seed.ts`, `e2e/storyboards.authoring.spec.ts`).
5. **Two examples in `src/` comments.** "Order Cancellation" in `KbChatDetails.tsx`, and
   `order-capture` in `shared/types/requirements.ts`. The current check misses them because they do
   not say "oms".

A reader of the tests sees a trading system where a project-neutral tool is meant to be, and new
tests copy the old names. Nothing stops that from growing.

## What Changes

- **One neutral sample project replaces the OMS one: "Acme Shop", an online shop.** The
  documentation already uses it in its examples (`C:\work\acme-shop`, "Acme Shop").
  - Knowledge base `knowledge-base/` (the default root); contracts `contracts/`; services
    `shop-api` and `shop-web`.
  - Storyboards such as `checkout` with customer, shop and payment-provider lanes.
  - Capabilities such as `cart-checkout`.

  The exact mapping is the design's job. Test intent and assertions stay the same; only the sample
  names change.
- **The spec-toolkit fixture** gets neutral modules (the Acme Shop services and knowledge base) and
  project-neutral policy and rule text. The spec CLI snapshots are regenerated from it. The
  fixture's `tools/spec.mjs` is engine code copied from the toolkit and is left as copied.
- **Host-repository tests are removed:** `omsSampleConfig.test.ts` and the `hostHas('oms-…')`
  cases listed above. They check the OMS repository's content, which belongs to that repository's
  own tests, and they never run here. Each one's behaviour is already covered by a fixture-based
  test; the design names the covering test for each. `hostHas` stays only if something else still
  uses it, such as the `OkfCli` tests, which name no OMS content.
- **A guard test** extends the project-neutral check from `src/` and packaging to `test/`, `e2e/`,
  `scripts/` and `src/`, for:
  - OMS names, with the existing pattern;
  - a list of order-management domain terms (the design fixes the list).

  It allows only an explicit list of intended mentions, each with a reason:
  - the guard tests' own patterns and samples;
  - the `docs-check` list of forbidden OMS names;
  - `packaging.test.ts`'s previous app id;
  - history pointers such as "a port of the oms docs-check".

  An allowance that no longer matches anything fails the test, so the list cannot go stale.
- The two `src/` comment examples use Acme Shop names.

No behaviour of the cockpit changes; only tests, fixtures, e2e seeds and two comments.

## Scope

### In scope

- Everything under `test/`, `e2e/` and `scripts/` that names OMS or uses order-management sample
  data; the two `src/` comments; the guard test.

### Out of scope

- `specs/changes/` and `specs/archive/`: ticket history keeps its OMS references.
- `specs/tools/`, `specs/templates/` and `specs/policies/`, the live toolkit. These are engine
  files, already project-neutral or owned by the engine.
- The word "order" on its own, and other generic words that an online shop also uses ("order",
  "fill", "state", "event"). Only OMS-specific terms are replaced and guarded.
- The `OkfCli` host tests (they run the host's `okf-check` and name no OMS content).

## Acceptance Criteria

- **AC-1** — Given the text files under `src/`, `test/`, `e2e/` and `scripts/` (excluding
  `node_modules`, generated assets and the inline base64 data in SVG fixtures), when the guard test
  scans them, then no line matches the OMS name pattern or the order-management term list, except
  lines covered by an entry in the guard's allow-list.
- **AC-2** — Given the guard's allow-list, when the guard test runs, then every entry still matches
  at least one line, so a stale entry fails the test.
- **AC-3** — Given sample text with an OMS name, a domain term and an allowed line, when the guard's
  checker reads it, then it reports the first two with file and line and not the third.
- **AC-4** — Given the repository, when it is searched, then:
  - `test/main/omsSampleConfig.test.ts` does not exist;
  - no test calls `hostHas` with a path that names OMS;
  - the design lists, for each removed host test, the fixture-based test that covers the same
    behaviour, and that test passes.
- **AC-5** — Given the neutralised spec-toolkit fixture, when the spec-ticket and spec CLI snapshot
  tests run, then they pass, and the snapshots name the neutral modules.
- **AC-6** — Given the change, when `npm run typecheck` and `npm test` run, then both pass, and the
  number of passing tests drops by at most the removed host tests (all of which are skipped today).
- **AC-7** — Given the e2e seeds with neutral names, when `npm run test:e2e` runs the storyboard
  specs, then they pass.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | None |
| Data (tables, migrations) | None |
| Events / Kafka topics | None |
| Consumers (oms-ui, downstream) | None. Tests, fixtures, e2e seeds and two comments only. |
| Knowledge base | None. `spec/` already uses Acme Shop examples. `test/fixtures/spec-toolkit/README.md` stays accurate. |

## Open Questions

- [resolved] Which neutral sample project? → Assumption: "Acme Shop", the online shop the
  documentation already uses, so tests and docs tell one story. Reversible: only sample names.
- [resolved] Remove the host-repository tests, or keep them pointing at OMS paths? → Assumption:
  remove them. They test the OMS repository's own content, never run in this repository, and each
  has fixture-based coverage (named in the design). If you would rather keep them as optional
  integration tests against whatever repository hosts the cockpit, say so at approval.
- [resolved] How far does "order-management names" go? → Assumption: OMS-specific terms (venues,
  traders, the order lifecycle, order state and capture, command and message classes, the outbox,
  time-to-ack metrics). Generic words that a shop also uses, such as "order", stay allowed.
- [resolved] Can the e2e storyboard specs run here? → Assumption: yes. `npm run test:e2e` builds
  and runs Playwright against Electron locally. CI does not run the e2e tests, so if they cannot run
  here, the ticket blocks on AC-7 instead of passing it.
