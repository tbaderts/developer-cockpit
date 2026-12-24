import { vi } from 'vitest';
import type { SpecTicketDetail, SpecTicketSummary, SpecVerifyCommand, SpecVerifyProgress } from '../../src/shared/types/specTickets';

export function summary(id: string, overrides: Partial<SpecTicketSummary> = {}): SpecTicketSummary {
  return {
    id,
    title: `Ticket ${id}`,
    type: 'feature',
    status: 'proposal',
    awaiting: '',
    autopilot: false,
    modules: ['shop-api'],
    approvals: [],
    owner: 'Alice',
    created: '2026-10-24',
    blockedFrom: '',
    blockedReason: '',
    withdrawnFrom: '',
    withdrawnReason: '',
    archived: false,
    dir: `specs/changes/${id}-x`,
    tasks: { done: 0, total: 0 },
    acs: [],
    recentLog: [],
    ...overrides,
  };
}

export function detail(id: string, overrides: Partial<SpecTicketDetail> = {}): SpecTicketDetail {
  return {
    ...summary(id),
    goal: 'The goal.',
    log: [],
    taskList: [],
    gate: null,
    evidence: null,
    next: 'Next step.',
    documents: {},
    ...overrides,
  };
}

export function verifyCommand(index: number, overrides: Partial<SpecVerifyCommand> = {}): SpecVerifyCommand {
  return {
    index, module: 'shop-api', command: `npm run check-${index}`, log: `evidence/shop-api-${index}.log`,
    expectedSeconds: 460, exitCode: null, seconds: null, ...overrides,
  };
}

/** A verify run of six commands in which `running` run since 2026-12-24 10:00 UTC. */
export function run(running: number[], command: Partial<SpecVerifyCommand> = {}, overrides: Partial<SpecVerifyProgress> = {}): SpecVerifyProgress {
  return {
    state: 'running', step: 'commands', stepIndex: 1, stepTotal: 5, stepStartedAt: '2026-12-24T10:00:00.000Z', note: '',
    running: running.map((i) => {
      const { exitCode: _e, seconds: _s, ...c } = verifyCommand(i, command);
      return { ...c, total: 6, startedAt: '2026-12-24T10:00:00.000Z' };
    }),
    commands: [1, 2, 3, 4, 5, 6].map((i) => verifyCommand(i, command)),
    ...overrides,
  };
}

/** Installs a mocked window.cockpit.specTickets and returns its mocks. */
export function mockCockpit() {
  const api = {
    list: vi.fn().mockResolvedValue({ user: 'Alice', types: ['feature', 'fix', 'refactor', 'spike', 'chore'], tickets: [summary('SPEC-0001')], errors: [] }),
    get: vi.fn().mockResolvedValue(detail('SPEC-0001')),
    run: vi.fn().mockResolvedValue({ exitCode: 0, stdout: 'ok', stderr: '', awaitingApproval: false }),
    saveDocument: vi.fn().mockImplementation(async (_id: string, _doc: string, content: string) => ({ status: 'saved', content })),
    draftGate: vi.fn().mockResolvedValue({ stage: 'proposal', pass: true, errors: [], warnings: [], exceptions: [] }),
    logTail: vi.fn().mockResolvedValue({ ok: true, lines: ['a log line'] }),
    toggleTask: vi.fn().mockImplementation(async () => ({ status: 'saved', content: '' })),
  };
  (window as unknown as { cockpit: unknown }).cockpit = { specTickets: api };
  return api;
}
