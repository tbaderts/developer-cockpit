// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { VerifyProgress } from '../../src/renderer/views/spec-tickets/VerifyProgress';
import type { SpecVerifyProgress } from '../../src/shared/types/specTickets';
import { mockCockpit, run, summary, verifyCommand } from './ticket-fixtures';

const NOW = Date.parse('2026-12-24T10:03:12.000Z');
const ticket = (verify: SpecVerifyProgress | null | undefined, overrides = {}) => summary('SPEC-0001', { status: 'verify', verify, ...overrides });
const card = () => screen.getByRole('region', { name: 'Verify progress' });
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('VerifyProgress (DC-0012)', () => {
  let api: ReturnType<typeof mockCockpit>;
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    api = mockCockpit();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // AC-1
  it('names step, command, position and times', async () => {
    const { rerender } = render(<VerifyProgress ticket={ticket(run([2], { expectedSeconds: 460 }))} />);
    await advance(0);
    for (const text of ['Step 1 of 5 · commands', '2 of 6 · shop-api', 'npm run check-2', '3m12s of about 7m40s']) {
      expect(within(card()).getByText(text)).toBeTruthy();
    }
    rerender(<VerifyProgress ticket={ticket(run([2], { expectedSeconds: null }))} />);
    expect(within(card()).getByText('3m12s, no estimate')).toBeTruthy();
  });

  // AC-2
  it('lists parallel and queued commands', async () => {
    const v = run([1, 3]);
    v.commands[1] = verifyCommand(2, { exitCode: 1, seconds: 75 });
    render(<VerifyProgress ticket={ticket(v)} />);
    await advance(0);
    expect(screen.getByText('1 of 6 · shop-api')).toBeTruthy();
    expect(screen.getByText('3 of 6 · shop-api')).toBeTruthy();
    const items = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((li) => li.textContent);
    expect(items('Queued').map((t) => t?.[0])).toEqual(['4', '5', '6']);
    expect(items('Finished')).toEqual(['2 · shop-api · npm run check-2 · exit 1, 1m15s']);
  });

  // AC-3
  it('elapsed counts up without the CLI', async () => {
    render(<VerifyProgress ticket={ticket(run([2]))} />);
    await advance(5000);
    expect(screen.getByText(/^3m17s/)).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
    expect(api.get).not.toHaveBeenCalled();
    expect(api.run).not.toHaveBeenCalled();
  });

  // AC-4
  it('shows the announced agent step with its note and time', async () => {
    render(<VerifyProgress ticket={ticket(run([], {}, { state: 'passed', step: 'review', stepIndex: 4, note: 'second round' }))} />);
    expect(within(card()).getByText('Step 4 of 5 · independent review · 3m12s')).toBeTruthy();
    expect(within(card()).getByText('second round')).toBeTruthy();
    await advance(3000);
    expect(within(card()).getByText('Step 4 of 5 · independent review · 3m15s')).toBeTruthy();
  });

  // AC-5
  it('an interrupted run names its command and does not count or read on', async () => {
    render(<VerifyProgress ticket={ticket(run([2], {}, { state: 'interrupted' }))} />);
    const before = card().textContent;
    expect(before).toMatch(/Interrupted/);
    expect(before).toContain('npm run check-2');
    await advance(5000);
    expect(card().textContent).toBe(before);
    expect(api.logTail).not.toHaveBeenCalled();
  });

  it('says when a run was interrupted before its first command', () => {
    render(<VerifyProgress ticket={ticket(run([], {}, { state: 'interrupted', step: 'policy-check' }))} />);
    expect(card().textContent).toContain('Stopped at the policy check');
  });

  // AC-6
  it('follows the log', async () => {
    api.logTail.mockResolvedValue({ ok: true, lines: ['<b>one</b>'] });
    render(<VerifyProgress ticket={ticket(run([2]))} />);
    await advance(0);
    expect(screen.getByLabelText('Log of command 2').textContent).toBe('<b>one</b>');
    api.logTail.mockResolvedValue({ ok: true, lines: ['<b>one</b>', 'two'] });
    await advance(3000);
    expect(screen.getByLabelText('Log of command 2').textContent).toBe('<b>one</b>\ntwo');
    expect(api.logTail).toHaveBeenCalledWith('SPEC-0001', 'evidence/shop-api-2.log');
  });

  // AC-7
  it('survives a missing log and a failing call', async () => {
    api.logTail.mockResolvedValue({ ok: false, message: 'evidence/shop-api-2.log cannot be read' });
    render(<VerifyProgress ticket={ticket(run([2]))} />);
    await advance(0);
    expect(within(card()).getByText('Log not shown: evidence/shop-api-2.log cannot be read')).toBeTruthy();
    api.logTail.mockRejectedValue(new Error('no handler'));
    await advance(2500);
    expect(within(card()).getByText('Log not shown: no handler')).toBeTruthy();
    expect(within(card()).getByText('2 of 6 · shop-api')).toBeTruthy();
  });

  it('never overlaps reads and drops an answer for an earlier command', async () => {
    let answer: (v: unknown) => void = () => {};
    api.logTail.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    const { rerender } = render(<VerifyProgress ticket={ticket(run([2]))} />);
    await advance(10_000);
    expect(api.logTail).toHaveBeenCalledTimes(1);
    api.logTail.mockResolvedValue({ ok: true, lines: ['third'] });
    rerender(<VerifyProgress ticket={ticket(run([3]))} />);
    await advance(0);
    answer({ ok: true, lines: ['late'] });
    await advance(0);
    expect(screen.getByLabelText('Log of command 3').textContent).toBe('third');
  });

  // AC-10
  it('stops reading when the run ends or the card closes', async () => {
    const { rerender, unmount } = render(<VerifyProgress ticket={ticket(run([2]))} />);
    await advance(3000);
    rerender(<VerifyProgress ticket={ticket(run([], {}, { state: 'passed', step: null, stepIndex: null }))} />);
    const afterEnd = api.logTail.mock.calls.length;
    expect(afterEnd).toBeGreaterThan(0);
    await advance(5000);
    expect(api.logTail).toHaveBeenCalledTimes(afterEnd);

    rerender(<VerifyProgress ticket={ticket(run([3]))} />);
    await advance(0);
    unmount();
    const afterClose = api.logTail.mock.calls.length;
    await advance(5000);
    expect(api.logTail).toHaveBeenCalledTimes(afterClose);
  });

  // AC-9
  it('shows nothing without progress, and nothing for done or archived tickets', () => {
    const empty = (t: ReturnType<typeof ticket>) => {
      const { container, unmount } = render(<VerifyProgress ticket={t} />);
      const none = container.innerHTML === '';
      unmount();
      return none;
    };
    expect(empty(ticket(undefined))).toBe(true);
    expect(empty(ticket(null))).toBe(true);
    expect(empty(ticket(run([], {}, { state: 'failed', step: null, stepIndex: null })))).toBe(true);
    expect(empty(ticket(run([2]), { status: 'done' }))).toBe(true);
    expect(empty(ticket(run([2]), { archived: true }))).toBe(true);
  });
});
