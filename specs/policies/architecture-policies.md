# Developer Cockpit Architecture Policies

These are the rules every spec ticket in this repository is designed against (`design.md` → Policy
Compliance) and verified against (`verification.md` → Policy Review). They condense the cockpit's
conventions (README, `spec/` design documents and the existing code) into checkable statements.

Each policy has a **Rule**, a **Why** and a **Check**. `auto` rules live in
[`rules.json`](rules.json) and run in `spec check` / `spec verify`. `review` questions are answered
by the agent and by the independent spec-reviewer.

Status vocabulary: in design, `comply` · `n/a` · `exception`; in verification, `PASS` · `N/A` ·
`EXCEPTION`. An `exception` always needs a justification and forces human approval of the design.

Headings must stay in the form `### P-NN — Title`: the spec CLI parses them.

---

## Product

### P-01 — The cockpit stays project-neutral

- **Rule:** nothing under `src/` names a particular project (its modules, services, URLs or domain).
  Everything project-specific comes from the project's `cockpit.yaml` or from the user's settings.
- **Why:** the cockpit is a generic tool. One hard-coded project name makes it wrong for every other
  project.
- **Check:** auto, through `test/main/noProjectSpecifics.test.ts` in `npm test`; review.

### P-02 — Infrastructure views are read-only unless a decision says otherwise

- **Rule:** views of external systems (Docker, Kubernetes, monitoring, Git) only read. An action that
  changes such a system needs a decision in design.md and a confirmation in the UI.
- **Why:** a developer tool that silently changes a cluster or a container stack causes the outages
  it was meant to explain.
- **Check:** review.

## Architecture

### P-03 — The renderer reaches the system only through preload IPC

- **Rule:** renderer code (`src/renderer/`) never imports Node APIs. It calls
  `window.cockpit.<area>.<method>`, which preload binds to `ipcMain` handlers in `src/main/ipc/`.
  The shapes are typed in `src/shared/types/`.
- **Why:** Electron's isolation model, and one place where every system access is visible and
  testable.
- **Check:** auto `R02`; review.

### P-04 — External commands run without a shell, with validated arguments

- **Rule:** CLIs (`docker`, `kubectl`, `git`, the project's spec CLI …) run through `execFile` /
  `spawn` with an argument list, behind an injectable seam for tests. Values that come from the
  renderer, labels or files are validated before they become arguments.
- **Why:** a shell turns a label or a ticket title into a command.
- **Check:** auto `R01`; review.

### P-05 — IPC handlers resolve to typed results and never throw

- **Rule:** a main-process service returns `{ ok, code?, message?, … }` (or a typed value) and never
  rejects across IPC. Failures are logged with a `[area]` prefix (`console.warn('[docker] …')`). The
  view shows the reason, and keeps the last good data where that helps.
- **Why:** a rejected IPC promise surfaces as an unexplained blank view.
- **Check:** review.

### P-06 — Settings and contracts evolve compatibly

- **Rule:**
  - New settings fields are optional or have defaults, so existing settings files still load.
  - An optional `infrastructure` key is listed in `ConfigService`'s `OPTIONAL_INFRASTRUCTURE_KEYS`,
    so `load()` does not drop it.
  - `cockpit.yaml` stays backward-compatible (zod defaults).
  - IPC result types only gain optional fields.
- **Why:** users upgrade the cockpit without editing their files. SPEC-0085 showed how a dropped
  key silently loses a setting.
- **Check:** review.

## Quality

### P-07 — Test first, every acceptance criterion is proven by an automated test

- **Rule:** each AC maps to at least one vitest test written before the implementation is complete.
  - Main-process logic goes in `test/main/`, with fake `execFile` and IPC.
  - Views go in `test/renderer/` (jsdom, Testing Library).
  - Production code changes come with test changes.
- **Why:** an AC without a test is an opinion.
- **Check:** review.

### P-08 — Simplicity and dependencies

- **Rule:** implement the smallest change that meets the acceptance criteria. No new npm dependency
  without a decision in design.md (Alternatives & Decisions) stating what was rejected and why.
- **Why:** every dependency is a long-term cost for a desktop app that ships them all.
- **Check:** review.

### P-09 — Documentation follows behaviour

- **Rule:** user-visible behaviour changes update the README (views table and the view's section) in
  the same ticket. A setting or `cockpit.yaml` key is documented where it is introduced.
- **Why:** the README is the cockpit's manual.
- **Check:** review.
