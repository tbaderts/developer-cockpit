import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { SpecTicketsService } from '../../src/main/services/SpecTicketsService';
import type { SpecCli } from '../../src/main/services/SpecCli';
import { createWorkspace, ticketMeta, type Workspace } from '../fixtures/workspace';

const COMMANDS = [
  { index: 1, module: 'shop-api', command: './gradlew check', log: 'evidence/shop-api-1.log', expectedSeconds: 460, startedAt: '2026-12-24T10:00:00.000Z', exitCode: 0, seconds: 450 },
  { index: 2, module: 'shop-web', command: 'npm test', log: 'evidence/shop-web-1.log', expectedSeconds: null, startedAt: '2026-12-24T10:08:00.000Z', exitCode: null, seconds: null },
];

describe('SpecTicketsService: verify progress (DC-0012)', () => {
  let ws: Workspace;
  let evidence: string;
  let svc: SpecTicketsService;
  const progress = (overrides: Record<string, unknown>) =>
    fs.writeFileSync(path.join(evidence, 'progress.json'), JSON.stringify({
      pid: process.pid, state: 'running', phase: 'commands', startedAt: '2026-12-24T10:00:00.000Z', endedAt: null, running: [2], commands: COMMANDS, ...overrides,
    }));

  beforeEach(() => {
    ws = createWorkspace();
    evidence = path.join(ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001', { status: 'verify' })), 'evidence');
    fs.mkdirSync(evidence);
    svc = new SpecTicketsService(ws.root);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    ws.cleanup();
  });

  it('maps a running and an interrupted run, in the list and the detail', async () => {
    progress({});
    const running = {
      state: 'running', step: 'commands', stepIndex: 1, stepTotal: 5, note: '',
      running: [{ index: 2, total: 2, module: 'shop-web', command: 'npm test', log: 'evidence/shop-web-1.log', startedAt: '2026-12-24T10:08:00.000Z', expectedSeconds: null }],
      commands: [{ index: 1, exitCode: 0, seconds: 450, expectedSeconds: 460 }, { index: 2, exitCode: null }],
    };
    expect((await svc.listTickets(false)).tickets[0].verify).toMatchObject(running);
    expect((await svc.getTicket('SPEC-0001')).verify).toMatchObject(running);

    const { pid } = spawnSync(process.execPath, ['-e', '']); // a process that has ended
    progress({ pid });
    expect((await svc.getTicket('SPEC-0001')).verify).toMatchObject({ ...running, state: 'interrupted' });
  });

  it('maps the step the agent announced', async () => {
    progress({ state: 'passed', running: [], agentStep: { step: 'review', note: 'second round', startedAt: '2026-12-24T10:20:00.000Z' } });
    expect((await svc.getTicket('SPEC-0001')).verify)
      .toMatchObject({ state: 'passed', step: 'review', stepIndex: 4, stepTotal: 5, note: 'second round', running: [] });
  });

  // AC-9
  it('older engine: tickets without verify, or with a garbled one, load without progress', async () => {
    const json = JSON.parse(ws.cli('list', '--json').stdout);
    const load = async (verify: unknown) => {
      const cli = { json: async () => ({ ...json, tickets: [{ ...json.tickets[0], verify }] }) } as unknown as SpecCli;
      return (await new SpecTicketsService(ws.root, cli).listTickets(false)).tickets[0].verify;
    };
    expect(await load(undefined)).toBeNull();
    expect(await load(null)).toBeNull();
    expect(await load('garbled')).toBeNull();
    expect(await load({ state: 'dancing' })).toBeNull();
    expect(await load({ state: 'running', running: 'x', commands: [null, 'y'] })).toMatchObject({ state: 'running', running: [], commands: [] });
  });

  // AC-6
  it('tail of a 50 MB log reads at most 64 KB and returns the last 20 lines, without the CLI', async () => {
    const file = path.join(evidence, 'shop-web-1.log');
    fs.writeFileSync(file, `${'x'.repeat(99)}\n`.repeat(500_000));
    fs.appendFileSync(file, Array.from({ length: 30 }, (_, i) => `\u001b[32mline ${i} ✓\u001b[39m\r\n`).join(''));
    expect(fs.statSync(file).size).toBeGreaterThan(50_000_000);
    const read = vi.spyOn(fs.promises, 'open');
    let bytes = 0;
    read.mockImplementation(async (...args) => {
      read.mockRestore();
      const handle = await fs.promises.open(...args);
      const original = handle.read.bind(handle) as (b: Buffer, o: number, l: number, p: number) => Promise<{ bytesRead: number; buffer: Buffer }>;
      handle.read = (async (b: Buffer, o: number, l: number, p: number) => {
        bytes += l;
        return original(b, o, l, p);
      }) as typeof handle.read;
      return handle;
    });
    const cli = vi.spyOn((svc as unknown as { cli: SpecCli }).cli, 'run');

    const tail = await svc.logTail('SPEC-0001', 'evidence/shop-web-1.log');
    expect(tail).toEqual({ ok: true, lines: Array.from({ length: 20 }, (_, i) => `line ${i + 10} ✓`) });
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThanOrEqual(64 * 1024);
    expect(cli).not.toHaveBeenCalled();
  });

  it('tail of a short log has all its lines; one very long line is cut to what was read', async () => {
    fs.writeFileSync(path.join(evidence, 'a.log'), 'one\ntwo');
    expect(await svc.logTail('SPEC-0001', 'evidence/a.log')).toEqual({ ok: true, lines: ['one', 'two'] });
    fs.writeFileSync(path.join(evidence, 'a.log'), '');
    expect(await svc.logTail('SPEC-0001', 'evidence/a.log')).toEqual({ ok: true, lines: [] });
    fs.writeFileSync(path.join(evidence, 'a.log'), 'y'.repeat(200_000));
    const long = await svc.logTail('SPEC-0001', 'evidence/a.log');
    expect(long.ok && long.lines.join('').length).toBe(64 * 1024);
    fs.appendFileSync(path.join(evidence, 'a.log'), '\n');
    const ended = await svc.logTail('SPEC-0001', 'evidence/a.log');
    expect(ended.ok && ended.lines.join('').length).toBe(64 * 1024 - 1);
  });

  // AC-7
  it('tail refuses paths outside evidence', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const secret = path.join(ws.root, 'secret.log');
    fs.writeFileSync(secret, 'secret');
    fs.writeFileSync(path.join(evidence, 'last-run.json'), '{}');
    fs.mkdirSync(path.join(evidence, 'folder.log'));
    const refused = [
      secret, 'evidence/../../../../secret.log', '../secret.log', 'evidence\\..\\x.log', 'evidence/sub/x.log', 'evidence/last-run.json',
      'evidence/missing.log', 'evidence/folder.log', '', undefined as never,
    ];
    for (const log of refused) {
      const r = await svc.logTail('SPEC-0001', log);
      expect(r, String(log)).toMatchObject({ ok: false });
      expect(!r.ok && r.message, String(log)).toBeTruthy();
    }
    expect(await svc.logTail('../SPEC-0001', 'evidence/a.log')).toMatchObject({ ok: false });
    expect(await svc.logTail('SPEC-0099', 'evidence/a.log')).toMatchObject({ ok: false });
  });

  it('tail refuses a symbolic link that leaves evidence', async (ctx) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const secret = path.join(ws.root, 'secret.log');
    fs.writeFileSync(secret, 'secret');
    try {
      fs.symlinkSync(secret, path.join(evidence, 'link.log'));
    } catch {
      return ctx.skip(); // Windows without the right to create links
    }
    expect(await svc.logTail('SPEC-0001', 'evidence/link.log')).toMatchObject({ ok: false });

    fs.rmSync(evidence, { recursive: true });
    fs.symlinkSync(ws.root, evidence); // the folder itself leads elsewhere
    expect(await svc.logTail('SPEC-0001', 'evidence/secret.log')).toMatchObject({ ok: false });
  });
});
