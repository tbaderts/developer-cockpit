# Proposal — DC-0020: Remove Prometheus from the Monitoring view

> **Stage 1 of 3 — why and what, not how.** The acceptance criteria below are the contract that
> the verify stage checks. If they are vague, the goal cannot be proven met.

## Why

The Monitoring view has two metric sources: `scrape`, which reads a service's Prometheus text
endpoint, and `promql`, which queries `monitoring.prometheusUrl`. The OMS removes its Prometheus
endpoints (SPEC-0168 in oms) and its `cockpit.yaml` already uses only `promql` against Mimir. The
`scrape` source also cannot send a token, so it cannot read an endpoint that needs a login. The
requester wants Prometheus gone from the view. Left alone, the cockpit keeps an unused parser and a
setting named after a server that does not run.

## What Changes

- **BREAKING** `monitoring.prometheusUrl` is renamed to `monitoring.metricsUrl`. It breaks every
  `cockpit.yaml` with `promql` panels; the oms file is changed at the same time.
- **BREAKING** The panel source `scrape` and the per-service `metricsUrl` are removed. It breaks
  project files that use them.
- Messages, the Settings text, README, `spec/` pages, the architecture diagram and the example file
  no longer mention Prometheus.

## Scope

### In scope

- Config schema, `MonitorService`, the text-format parser, the monitor store, their tests, the docs,
  and the one key in `oms/cockpit.yaml`.

### Out of scope

- The `promql` source and the query API it calls: Mimir answers it, and every tile depends on it.
- Health checks and service tiles.
- Archived tickets.

## Acceptance Criteria

- **AC-1** — Given `monitoring.metricsUrl` points to a query API, when the Monitoring view polls, then stat, bars and timeseries panels show the same values as with `prometheusUrl` before.
- **AC-2** — Given a `cockpit.yaml` that still has `monitoring.prometheusUrl`, when it is loaded, then the reported problem names the key and its replacement `metricsUrl`.
- **AC-3** — Given a panel with `source.kind: scrape` or a service with `metricsUrl`, when the file is loaded, then the reported problem names that entry and says the scrape source was removed.
- **AC-4** — Given the query API is unreachable, when the view polls, then each panel shows its own error and the service health checks still appear.
- **AC-5** — Given the repository without `specs/`, when it is searched for "prometheus" in any case, then the only matches are the AC-2 migration message and its test.

## Impact

| Area | Impact |
|---|---|
| Modules | developer-cockpit |
| Contracts (OpenAPI / Avro) | none |
| Data (tables, migrations) | none |
| Events / Kafka topics | none |
| Consumers (oms-ui, downstream) | every project's `cockpit.yaml`; oms is changed together with this ticket |
| Knowledge base | README, spec/02-architecture, spec/03-views, spec/04-data-model, architecture.svg, examples/cockpit.yaml |

## Open Questions

- [resolved] Keep reading the old key silently? → assumption: no; a clear message is enough, since the oms file is the only known user.
