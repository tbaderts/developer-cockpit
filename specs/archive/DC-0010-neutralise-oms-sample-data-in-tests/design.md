# Design — DC-0010: Neutralise OMS sample data in tests

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

**The existing guard.** `test/main/noProjectSpecifics.test.ts` (SPEC-0076, extended in DC-0006)
scans `src/` and the packaging files. It uses:
- `PROJECT_NAME` (`oms` as a word, or the start of `oms-` and `oms_` names) and `PROJECT_IDENT`
  (`omsX` and `OmsX`);
- a helper `hitsIn(label, text)` that returns `file:line: text`;
- a `files()` walker over the text extensions `ts|tsx|js|mjs|cjs|html|css|json|md`.

**What a scan of `src/ test/ e2e/ scripts/` finds.** The scan uses those patterns plus the term list
below, over `.ts .tsx .js .mjs .cjs .html .css .json .md .yaml .yml .http .avsc .txt`. On
2026-12-11 it found about 570 hits in 72 files. The most frequent sample names:
- `oms-core` (76), `oms` and `OMS` as words (109), `oms-knowledge-base` (46), `oms-cmd-api` (21),
  `oms-contracts` (16);
- the `order-lifecycle` storyboard and KB pages (≈50), "Order Capture" and `order-capture` (≈26);
- `OrderCreateCmd` (17), `OrderMessage` (15), venue and trader (≈45), outbox (≈15);
- `OMS-DRIFT` and `OMS-AGE` (Docker freshness labels in tests), `org.example.oms`, and the
  `github.com/tbaderts/oms` remote.

The files with the most hits:
- `KbService.test.ts`, `storyboardMermaid.test.ts`, `KbHealthPanel.test.tsx` and
  `SpecsService.contracts.test.ts`;
- `workspaces.ipc.test.ts`, `KbTree.test.tsx`, `WorkspacesService.test.ts` and `DockerService.test.ts`;
- `LinkIndexService.test.ts` and `DockerView.test.tsx`;
- the fixtures `test/fixtures/workspace.ts`, `test/fixtures/storyboards.ts` and
  `test/renderer/storyboard-fixtures.ts`;
- `test/fixtures/spec-toolkit/{config.json, policies/*, templates/*}` and the five
  `test/main/__snapshots__/spec-cli/*.txt` files;
- `e2e/storyboard-seed.ts` and `e2e/storyboards.authoring.spec.ts`.

`test/fixtures/storyboards/excalidraw-export.excalidraw.svg` hits only inside an inline base64
font, which is not text anyone reads. `.svg` is not a scanned extension.

**Intended mentions:**

| Where | What | Why |
|---|---|---|
| `noProjectSpecifics.test.ts` | the patterns and their samples (`OmsHealth`, `oms_orders`, `com.oms.x`) | the guard itself |
| `scripts/docs-check/docs-check.config.json` | the forbidden names (`oms-core`, `omsCoreUrl`, …) | docs-check's own check |
| `scripts/docs-check/docs-check.mjs:3` | "A port of the oms …" | history pointer |
| `test/main/packaging.test.ts:14` | `PREVIOUS_APP_ID = 'com.oms.developer-cockpit'` | DC-0006's installer GUID pin |
| `test/main/ConfigService.test.ts` | `omsCoreUrl` | a real legacy setting that old `config.json` files still carry and `load()` drops |
| `test/fixtures/spec-toolkit/tools/spec.mjs:307` | engine comment "(oms-ui: frontend …)" | engine code, copied verbatim |
| `test/main/AiService.test.ts` | `not.toMatch(/\bOMS\b\|order management/i)` | a guard: the AI prompts name no project (found during T-4) |
| `test/main/RequirementsService.test.ts` | `const LEGACY = [...].map((s) => \`oms-${s}\`)` | a guard: the legacy knowledge-base folder names stay out of `src/` (found during T-4) |
| `test/shared/projectConfig.test.ts` | `not.toMatch(/(?<![a-z0-9])oms(?![a-z0-9])/i)` | a guard: the generated `cockpit.yaml` names no project (found during T-4) |

**The host tests** (in this repository `hostHas()` is always false, because `REPO_ROOT ===
COCKPIT_ROOT`):

| Host test | What it checks | Covering fixture-based test |
|---|---|---|
| `test/main/omsSampleConfig.test.ts` (whole file, 3 tests) | the OMS repository's `cockpit.yaml`, `docker-compose.yml` and `.http` files | `test/shared/projectConfig.test.ts` (parse and validate a `cockpit.yaml`), `test/shared/httpFile.test.ts` (parse `.http` files) |
| `checkStoryboards.test.ts` › describe "check:storyboards on the repository corpus" (2 tests) | the OMS storyboards corpus and its `_templates` and `_library` | the corpus check: `checkStoryboards.test.ts` › "passes both modes for a clean, evidenced corpus and lists provenance", plus the three other fixture cases. Templates and the stencil library: `StoryboardService.writes.test.ts` (create from the built-in templates, lines 221, 301, 381) and `StoryboardService.scan.test.ts:87` (corrected after the verify review) |
| `KbService.test.ts` › "categories are the top-level folders of the real knowledge base" | the categories of the OMS knowledge base | `KbService.test.ts` › "folders nest at every depth and list only their own documents (SPEC-0061)" |
| `LinkIndexService.test.ts` › "reads the real repository contracts and knowledge base" | the OMS contracts and knowledge base | `LinkIndexService.test.ts` › "indexes operation ids, command types, avro records, state transitions and requirement ids" |
| `RequirementsService.test.ts` › "reads the real knowledge base: every FR and NFR file…" | the OMS knowledge base requirements | `RequirementsService.test.ts` › the four SPEC-0061 layout tests (capabilities, use cases, FR mapping, actors) |
| `SpecsService.contracts.test.ts` › "parses domain entities from the repository's oms-contracts" | `parseEntities()` on the OMS contracts | **None today.** A new fixture test replaces it (Approach 4). |
| `svgSafety.test.ts` › "still accepts the repository sketch and safe fragment references in presentation attributes" | an OMS storyboard sketch, plus a fixture-only assertion on `fill="url(#g)"` and `clip-path="url( '#c' )"` | `svgSafety.test.ts` › "accepts a real Excalidraw export…". The fixture-only assertion moves into "accepts fragment references and data:image URLs". |

`hostHas` is still used by `OkfCli.test.ts` (out of scope), so it stays.

## Approach

1. **The guard (written first).** In `test/main/noProjectSpecifics.test.ts`:
   - Add `DOMAIN_TERM`, the order-management terms, case-insensitive, matched as whole words:
     ```
     venues?|traders?|order[-_ ]?(lifecycle|state|capture|cancellation|events?)|
     Order(Create|Accept)(Cmd|Command\w*)|OrderMessage|Order(Capture|Replay)Service|
     OrderEventAppender|OrderService|outbox\w*|ExecutionService|time to (ack|market)|order management|
     UNACK|PendingCancel|buy[- ]gold|precious[- ]metals|route[- ]to[- ]market|market instruction|
     exchange[-_ ]simulator|blotter|spot[- ](fx[- ])?trade|FIX gateways?
     ```
     The second line onward was added after the verify review: the trading samples without "oms".
   - Add `ALLOWED: { file, line: RegExp, reason }[]`, the six intended mentions above plus this
     file itself (`line: /./`, "the guard's own patterns and samples").
   - Add a pure `sampleDataHits(files: {label, text}[], allowed)` that returns the hits not covered
     by an allowance, and the allowances that matched nothing (`stale: <file> <line>`).
   - New tests, in a describe "test and e2e sample data is project-neutral (DC-0010)":
     - **AC-3:** a sample text with `oms-core`, `venue` and an allowed line gives exactly the two
       hits with their line numbers.
     - **AC-2:** an allowance for a file that does not contain its pattern is reported as stale.
     - **AC-1 and AC-2 on the real tree:** the scan of `src/ test/ e2e/ scripts/` with the extended
       extension list (skipping `node_modules` and `src/renderer/public/excalidraw-assets`) has no
       hits and no stale allowances.

   The existing `srcHasNoOmsReferences` test stays.
2. **The sample mapping.** Applied file by file, by a scripted replacement of the exact strings
   below, longest first. Then each file is reviewed and tests are re-run, to fix spots where the
   meaning or a sort order depends on the name.

   | OMS sample | Acme Shop sample |
   |---|---|
   | `oms-knowledge-base` | `shop-knowledge-base` |
   | `oms-contracts` | `shop-contracts` |
   | `oms-core` | `shop-api` |
   | `oms-ui` | `shop-web` |
   | `oms-cmd-api` | `shop-checkout-api` |
   | `oms-query-api` | `shop-catalog-api` |
   | `oms-mcp-server` | `shop-mcp-server` |
   | `oms-streaming-service` | `shop-events` |
   | `oms-exchange-simulator` | `payment-simulator` |
   | `oms-kb-explorer` | `kb-explorer` |
   | `oms-requirements` | `shop-requirements` |
   | `org.example.oms` | `org.example.shop` |
   | `github.com/tbaderts/oms` | `github.com/acme/shop` |
   | `C:/ws/oms`, `/nonexistent-posix-home/oms` | `…/shop` |
   | `UC-OMS-001` | `UC-SHOP-001` |
   | `OMS-DRIFT`, `OMS-AGE` | `SHOP-DRIFT`, `SHOP-AGE` |
   | `omsCore`, `omsCoreBtn` (Docker view test ids) | `shopApi`, `shopApiBtn` |
   | `oms-storyboard.excalidrawlib` | `shop-storyboard.excalidrawlib` |
   | `order-lifecycle`, "Order lifecycle", `ORDER_LIFECYCLE` | `checkout`, "Checkout", `CHECKOUT` |
   | `place-and-fill-order`, `place-and-fill-an-order` | `pay-for-a-cart` |
   | `order-state`, "Order states", "order state", `ORDER_STATE` | `cart-state`, "Cart states", "cart state", `CART_STATE` |
   | `order-capture`, "Order Capture", "Order capture", `OrderCaptureService` | `cart-checkout`, "Cart Checkout", "Cart checkout", `CheckoutService` |
   | `order-cancellation`, "Order Cancellation" | `refunds`, "Refunds" |
   | `OrderCreateCmd`, `OrderAcceptCmd`, `OrderAcceptCommandProcessor` | `CartCreateCmd`, `CartCheckoutCmd`, `CartCheckoutCommandProcessor` |
   | `OrderMessage`, `OrderEventAppender`, `OrderReplayService`, `OrderService` | `CartMessage`, `CartEventAppender`, `CartReplayService`, `CartService` |
   | `ExecutionService`, `Execution` (Avro record) | `PaymentService`, `Payment` |
   | `order_events`, "Order events" | `cart_events`, "Cart events" |
   | `OutboxRelay`, `OutboxMessage`, `outbox.md`, "Outbox" | `NotificationRelay`, `NotificationMessage`, `notifications.md`, "Notifications" |
   | `venue-rejects`, venue, Venue, "venue / exchange" | `payment-declined`, payment provider, Payment provider, "payment provider" |
   | trader(s), Trader | customer(s), Customer |
   | `OMS`, `oms` as a plain word in prose, titles or ids | `Acme Shop`, `shop`, as the sentence needs |

   **Second pass (added after the verify review, 2026-12-11).** The first pass left the trading
   sample data that has no "oms" in it. In particular, the main storyboard example was half
   renamed: a shop routing an order to a market lane that a payment provider declines. The story
   becomes a coherent shop checkout. Step titles stay identical to their slugs, because some tests
   derive ids from titles.

   | Trading sample | Acme Shop sample |
   |---|---|
   | storyboard `buy-gold-mobile`, "Buy gold via mobile app", "Buy gold mobile", `buy-gold-via-mobile-app` | `place-order-mobile`, "Place an order via mobile app", "Place order mobile", `place-an-order-via-mobile-app` |
   | domain `precious-metals` | `retail` |
   | e2e `buy-gold`, "Buy gold", "The customer buys gold." | `place-an-order`, "Place an order", "The customer places an order." |
   | steps `request-quote` "Request quote", `accept-quote` "Accept quote", `route-to-market` "Route order to market", `fill` "Fill returned" | `fill-cart` "Fill cart", `confirm-cart` "Confirm cart", `request-payment` "Request payment", `paid` "Payment confirmed" |
   | lane `market` "Market" | `payments` "Payment provider" |
   | data "Quote", "Market instruction" | "Cart", "Payment request" |
   | prose: requests and accepts a quote, routes the order to market; quote expired, re-quote, a new quote | fills a cart and confirms it, requests the payment; cart expired, refill cart, a new cart |
   | order states `UNACK`, `LIVE`, `FILLED`, `REJ`, `PendingCancel` | `PENDING`, `PAID`, `SHIPPED`, `REFUNDED`, `CancelRequested` |
   | container `exchange-simulator`, lane `exchange` "Exchange", "The exchange." | `payment-simulator`, `payments` "Payment provider", "Takes the card payments." |
   | "Blotter", `fx/spot-trade` "Spot trade", "Spot FX trade", "FIX gateways" | "Order history", `returns/return-an-item` "Return an item", "Return an item", "payment gateways" |
   | Avro enum `Side` with `BUY` | `Currency` with `EUR` |
   | spec-toolkit modules `payment-simulator`, `kb-explorer` | `shop-payment-simulator`, `shop-kb-explorer`, so the fixture rule glob `shop-*/src/main/java/**` covers them as `oms-*` did |

   Left as generic: "order" and "orders", and "exchange" in the sense of a chat question and answer
   (`kbChatStore.test.ts`).

   Test intent, structure and assertions are kept. Only sample strings change, and expected
   values change exactly as their inputs do.
3. **The spec-toolkit fixture.**
   - `config.json`: modules become `shop-api`, `shop-web`, `shop-contracts` and
     `shop-knowledge-base`, with their commands and paths renamed to match.
   - `policies/architecture-policies.md` and `policies/rules.json`: module names and OMS examples
     renamed as in the mapping; the rule logic is unchanged.
   - `templates/*`: the example comments use Acme Shop names.
   - `tools/spec.mjs` is untouched (allowed).

   `test/fixtures/workspace.ts` names `shop-knowledge-base` as the ticket module. The five spec CLI
   snapshots are regenerated with `vitest -u` on the snapshot test, and the diff is checked to
   contain only the renames.
4. **The host tests.**
   - Delete `test/main/omsSampleConfig.test.ts`, the `checkStoryboards` host describe, and the
     `KbService`, `LinkIndexService`, `RequirementsService` and `svgSafety` host cases.
   - Move the svg fixture assertion into the fragment-reference test.
   - Replace the `SpecsService` host case with "parses domain entities from the fixture contracts
     (DC-0010)". It writes a minimal OpenAPI file with a `CartCreateCmd` schema and an Avro enum
     `Side`, and checks the same three things the host test did: both sources, the command entity,
     and the enum kind.
   - Remove imports that are no longer used (`REPO_ROOT`, `hostHas`) from the edited files.
5. **The e2e seeds.** `e2e/storyboard-seed.ts` and `e2e/storyboards.authoring.spec.ts` use the
   mapping. Selectors that use seeded titles change with them.
6. **The two `src/` comments.** `KbChatDetails.tsx:84` becomes "file.md > Refunds > Summary";
   `requirements.ts:10` becomes `cart-checkout`.

## Contract Changes

None — no IPC, settings, `cockpit.yaml` or file format changes. Only test data, fixtures and two
comments change.

## Data & Persistence

None — test fixtures are created in temporary folders. The checked-in fixtures (spec-toolkit,
snapshots) are test inputs, not user data.

## Events & Messaging

None — no events change.

## Domain, State & Orchestration

None — no behaviour changes.

## Alternatives & Decisions

- **Decision: Acme Shop as the single sample project** (approved in the proposal). Its names
  avoid every guarded term: payment provider instead of venue, customer instead of trader, cart and
  checkout instead of order lifecycle and capture, notifications instead of outbox.
- **Decision: the guard lives in `noProjectSpecifics.test.ts`**, next to the patterns it reuses,
  instead of a second file that copies them.
- **Decision: the allow-list matches by file plus a line pattern**, not by line number, so that
  edits above an allowed line do not break it. A stale entry fails the test (AC-2).
- **Decision: `omsCoreUrl` in `ConfigService.test.ts` stays (allowed).** It is the real legacy key
  that old `config.json` files contain, so the test proves the real migration case. Renaming it
  would test an invented key.
- **Decision: the fixture's `tools/spec.mjs` stays byte-for-byte** as copied from the engine
  (allowed), so that refreshing the fixture from the toolkit stays a plain copy.
- **Decision: a scripted, then reviewed replacement.** It is a one-off script in the session's
  scratchpad, not committed. Each file is then reviewed by the test run and by `git diff`.
- **Decision: the base64 font in the SVG fixture is out of scope.** `.svg` is not scanned (it is
  not text a reader sees), and changing the font data would change the fixture's purpose (a real
  Excalidraw export).
- **Decision: the term list is in the test, not in `docs-check`.** `docs-check` guards the
  documentation; this guard covers code and tests.
- No new dependencies or build changes (P-08).

## Risks & Mitigations

- **A rename changes a test's meaning**, for example a sort order or a string length that the
  test relies on. Example: `venue-rejects-because-of-an-unusually-long-reason` tests truncation.
  Mitigation: the replacements keep the role of each string (a long name stays long). The full
  suite must pass with the same number of tests minus the removed host tests (AC-6), and the
  reviewer reads the diff.
- **A snapshot regeneration hides a real change.** Mitigation: the regenerated snapshots are
  diffed, and the diff may only contain the renamed module names.
- **The e2e run cannot start here** (an Electron binary or display is missing). Mitigation: run
  `npm run test:e2e` early, in the task that changes the seeds. If it cannot run, block, as the
  proposal says.
- **The term list catches a legitimate generic word.** For example, "order" alone is not in the
  list, and `order[-_ ]?state` would not match "ordered state". Mitigation: the AC-3 sample test
  pins what is caught, and an allowance with a reason handles any real exception.

## Test Strategy

| AC | Level | Test | What it asserts |
|---|---|---|---|
| AC-1 | repository scan | `test/main/noProjectSpecifics.test.ts` › "test and e2e sample data is project-neutral (DC-0010)" › "the repository has no OMS sample data outside the allow-list" | `sampleDataHits` over `src/ test/ e2e/ scripts/` returns no hits; the scan covers more than 300 files |
| AC-2 | unit and scan | `noProjectSpecifics.test.ts` › "a stale allowance is reported", and the repository test | an allowance for a file without its pattern yields `stale: …`; the real allow-list has no stale entries |
| AC-3 | unit | `noProjectSpecifics.test.ts` › "sampleDataHits reports names and terms with file and line, and skips allowed lines" | sample text gives exactly `x.ts:1: … oms-core …` and `x.ts:2: … venue …`, and nothing for the allowed line 3 |
| AC-4 | scan and existing tests | `noProjectSpecifics.test.ts` › "no host-repository tests remain (DC-0010)"; `SpecsService.contracts.test.ts` › "parses domain entities from the fixture contracts (DC-0010)"; the covering tests in Context | `omsSampleConfig.test.ts` is absent; no `hostHas(` argument matches the OMS pattern; the new `parseEntities` fixture test passes |
| AC-5 | existing tests | `test/main/SpecTicketsService*.test.ts`, the spec CLI snapshot test (`__snapshots__/spec-cli`) | pass with the neutralised fixture; the snapshots contain `shop-knowledge-base` and no `oms` |
| AC-6 | build | `npm run typecheck`, `npm test` via `spec verify` | both exit 0; passing tests ≥ the 942 before minus 0 (the host tests were skipped, not passing) plus the new tests; skipped tests drop by the removed host tests |
| AC-7 | e2e | `npm run test:e2e` (Playwright: `storyboards.authoring`, `storyboards.export`, `storyboards.lazy`, `smoke`, `connection`) | exit 0, output kept as evidence in verification.md |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | This ticket's purpose: tests, fixtures and seeds become project-neutral, and the guard now covers them. |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | n/a | No view behaviour changes. |
| P-03 | The renderer reaches the system only through preload IPC | n/a | No renderer code changes beyond one comment. |
| P-04 | External commands run without a shell, with validated arguments | n/a | No commands are added. |
| P-05 | IPC handlers resolve to typed results and never throw | n/a | No IPC handler changes. |
| P-06 | Settings and contracts evolve compatibly | n/a | No settings or contract changes. The legacy-key test keeps its real key. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | The guard is written first and fails on today's tree with the hits listed in Context. Every AC maps to a test above. Coverage of each removed host test is named, and the one gap (`parseEntities`) gets a new fixture test. |
| P-08 | Simplicity and dependencies | comply | No dependencies. The replacement script is not committed, and the guard reuses the existing patterns and walker. |
| P-09 | Documentation follows behaviour | comply | No user-visible behaviour changes. `spec/` already uses Acme Shop examples, and `test/fixtures/spec-toolkit/README.md` stays accurate. |

## Knowledge Base Updates

None — no behaviour changes. The design documents in `spec/` already use the Acme Shop examples
this ticket adopts.
