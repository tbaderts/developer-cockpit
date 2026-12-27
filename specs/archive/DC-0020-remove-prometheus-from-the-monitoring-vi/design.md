# Design — DC-0020: Remove Prometheus from the Monitoring view

> **Stage 2 of 3 — how.** Concrete enough that the plan can be written without re-reading the
> code, and checked line by line against the architecture policies. Write "None — <reason>" for a
> section that genuinely does not apply.

## Context

- `src/shared/projectConfig.ts` defines `monitoring.prometheusUrl`, `services[].metricsUrl` and the
  panel sources `promql` and `scrape`.
- `src/main/services/MonitorService.ts` queries the API for `promql` panels, and fetches and parses the
  text format for `scrape` panels with `src/shared/prometheusParser.ts`.
- `src/renderer/stores/monitor.ts` derives rates and series across polls, for `scrape` panels only.
- `oms/cockpit.yaml` has used only `promql` panels since 2026-12-25.
- Closest example: the cross-field rules in the same schema and `crossFieldRules_reportedWithPath`.
- Read: `spec/02-architecture.md`, `spec/03-views.md`, `spec/04-data-model.md`.

## Approach

1. **Schema.** `monitoring.metricsUrl` replaces `prometheusUrl`. `prometheusUrl` stays in the schema only
   as a rejected key, and so does `services[].metricsUrl`. `scrape` leaves the source type.
2. **MonitorService.** The scrape branch, the per-poll scrape cache and the parser import go. The query
   code stays the same and reads `metricsUrl`. The message for an answer that is not JSON becomes
   "not a metrics query API answer".
3. **Store.** `reducePoll` returns each panel result as it came. `PanelView`, `SERIES_LENGTH` and the
   rate code go; `MonitorData.panels` becomes `PanelResult[]`.
4. **Deleted.** `src/shared/prometheusParser.ts` and `test/shared/prometheusParser.test.ts`.
5. **Text.** Settings view, README, the three `spec/` pages, `spec/images/architecture.svg` ("Services and
   metrics API") and `examples/cockpit.yaml`, whose scrape panel becomes a `promql` panel.
6. **oms.** `prometheusUrl:` becomes `metricsUrl:` in `oms/cockpit.yaml` in the same sitting, and the
   cockpit is restarted. That line is committed in oms with SPEC-0168.

## Contract Changes

`cockpit.yaml`, **BREAKING** (see P-06):

```ts
const removed = (message: string) => z.never({ error: message }).optional();

// service
metricsUrl: removed('metricsUrl of a service was removed with the scrape source; use a promql panel'),

const panelSource = z.object({
  kind: z.literal('promql', {
    error: (i) => (i.input === 'scrape' ? 'The scrape source was removed; use kind: promql' : undefined),
  }),
  query: z.string().trim().min(1),
});

// monitoring
metricsUrl: httpUrl.optional(),
prometheusUrl: removed('prometheusUrl was renamed; use monitoring.metricsUrl'),
```

Tried with the installed zod 4.6.7: each case reports its own path and message. The IPC types lose no
field; only the comments on `PanelResult` change.

## Data & Persistence

None — nothing the cockpit stores refers to these settings.

## Events & Messaging

None — the `monitor:config` and `monitor:poll` channels keep their shapes.

## Domain, State & Orchestration

An invalid `cockpit.yaml` behaves as today: the problems are listed with their paths in Settings and in
the Monitoring view, and the defaults apply to the whole file until it is fixed.

## Alternatives & Decisions

- **Decision: rename to `metricsUrl` and reject the old key with a message** — rejected: accepting both
  names, which keeps the word and a second path for one known user. Rejected: ignoring the old key,
  because panels would fail with "no metricsUrl" and no hint why.
- **Decision: reuse the name `metricsUrl` one level up** — it was a service setting until now. Rejecting
  it there with its own message prevents a mix-up.
- **Decision: keep `promql` as the kind** — it names the query language, which Mimir speaks.
- **Dependencies:** none added or removed.
- **Changed during implementation:** `SettingsView` now cancels the timer that hides its "Saved!" notice
  when the view closes, because the timer firing after a test file had ended made the full `npm test`
  fail with an uncaught error. The defect is older than this ticket; `SettingsView.test.tsx` covers it.

## Risks & Mitigations

- **A project file with the old key loses all its settings until it is edited**, because the whole file
  falls back to defaults. The message names the replacement; the oms file changes at the same time.
- **A host-native run without the observability stack has no tiles.** Already so since the oms tiles
  moved to Mimir; health checks are unaffected.
- **The leftover check could flag a legitimate future mention.** It lists its allowed lines in one place.

## Test Strategy

| AC | Level (unit / web-mvc / integration / e2e) | Test class#method | What it asserts |
|---|---|---|---|
| AC-1 | unit | test/main/MonitorService.test.ts: promql panels (existing, on `metricsUrl`) | stat, bars and timeseries values unchanged |
| AC-1 | unit | test/renderer/monitor-store.test.ts: panel results pass through | the store shows a query series as it came |
| AC-2 | unit | test/shared/projectConfig.test.ts: `prometheusUrl_reportedAsRenamed` | path `monitoring.prometheusUrl`, message names `monitoring.metricsUrl` |
| AC-3 | unit | test/shared/projectConfig.test.ts: `scrapeSourceAndServiceMetricsUrl_reportedAsRemoved` | the path of the panel and of the service, message says removed |
| AC-4 | unit | test/main/MonitorService.test.ts: unreachable query API | each panel has its error, the checks are still returned |
| AC-5 | unit | test/main/noRemovedMetricsSource.test.ts (new, like noProjectSpecifics.test.ts) | no match outside `specs/` except the migration message and its test |

## Policy Compliance

| Policy | Title | Status | How / Justification |
|---|---|---|---|
| P-01 | The cockpit stays project-neutral | comply | no project name enters `src/`; the oms change stays in the oms file |
| P-02 | Infrastructure views are read-only unless a decision says otherwise | comply | the view only reads |
| P-03 | The renderer reaches the system only through preload IPC | comply | the renderer still uses only `monitor:config` and `monitor:poll` |
| P-04 | External commands run without a shell, with validated arguments | n/a | no external command |
| P-05 | IPC handlers resolve to typed results and never throw | comply | a failing query still becomes a panel error, never a rejection |
| P-06 | Settings and contracts evolve compatibly | exception | `prometheusUrl` and the scrape source are removed, so a file using them no longer loads. The goal asks for the removal, the only known file is changed at the same time, and the error names the replacement. Accepting the old key would keep what the ticket removes. |
| P-07 | Test first, every acceptance criterion is proven by an automated test | comply | every AC has a vitest test, written first |
| P-08 | Simplicity and dependencies | comply | one parser and one branch removed, no new dependency |
| P-09 | Documentation follows behaviour | comply | README, spec pages, diagram and example change in this ticket |

## Knowledge Base Updates

- `README.md`: feature list and the `monitoring` row.
- `spec/02-architecture.md`, `spec/03-views.md`, `spec/04-data-model.md`: sources, keys and `MonitorService`.
- `spec/images/architecture.svg`: label and description.
- `examples/cockpit.yaml`: key and panel.
