// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TicketActions } from '../../src/renderer/views/spec-tickets/TicketActions';
import { useSpecTicketsStore } from '../../src/renderer/stores/specTickets';
import { TicketDetail } from '../../src/renderer/views/spec-tickets/TicketDetail';
import { detail, mockCockpit, summary } from './ticket-fixtures';

describe('TicketActions', () => {
  afterEach(() => {
    cleanup();
    useSpecTicketsStore.setState(useSpecTicketsStore.getInitialState(), true);
  });

  it('shows exit code and output', async () => {
    const api = mockCockpit();
    api.run.mockResolvedValue({ exitCode: 1, stdout: 'SPEC-0001 gate "proposal": FAIL\n  ERROR no ACs', stderr: '', awaitingApproval: false });
    render(<TicketActions ticket={detail('SPEC-0001')} />);

    fireEvent.click(screen.getByRole('button', { name: 'Advance' }));
    await screen.findByText('exit 1');
    expect(screen.getByText(/ERROR no ACs/)).toBeTruthy();
    expect(api.run).toHaveBeenCalledWith({ kind: 'advance', id: 'SPEC-0001' });
  });

  it('runs note, block and reopen through input dialogs', async () => {
    const api = mockCockpit();
    render(<TicketActions ticket={detail('SPEC-0001', { status: 'design' })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Note…' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'note', id: 'SPEC-0001', text: 'hello' }));

    fireEvent.click(screen.getByRole('button', { name: 'Block…' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'waiting' } });
    fireEvent.click(screen.getByRole('button', { name: 'Block ticket' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'block', id: 'SPEC-0001', reason: 'waiting' }));

    fireEvent.click(screen.getByRole('button', { name: 'Reopen…' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'rethink' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reopen ticket' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'reopen', id: 'SPEC-0001', stage: 'proposal', reason: 'rethink' }));
  });

  it('unblock, autopilot and reopen of a blocked ticket', async () => {
    const api = mockCockpit();
    render(<TicketActions ticket={detail('SPEC-0001', { status: 'blocked', blockedFrom: 'plan', blockedReason: 'x' })} />);

    expect(screen.queryByRole('button', { name: 'Block…' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Advance' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'unblock', id: 'SPEC-0001' }));

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'autopilot', id: 'SPEC-0001', on: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Reopen…' }));
    const stages = [...(screen.getByLabelText('Back to stage') as HTMLSelectElement).options].map((o) => o.value);
    expect(stages).toEqual(['proposal', 'design']);
    fireEvent.change(screen.getByLabelText('Back to stage'), { target: { value: 'design' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'redo design' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reopen ticket' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'reopen', id: 'SPEC-0001', stage: 'design', reason: 'redo design' }));
  });

  // SPEC-0040 AC-5
  it('Withdraw… asks for a reason and runs the action; not offered when done or archived', async () => {
    const api = mockCockpit();
    const { unmount } = render(<TicketActions ticket={detail('SPEC-0001', { status: 'design' })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw…' }));
    const confirm = screen.getByRole('button', { name: 'Withdraw ticket' }) as HTMLButtonElement;
    expect(confirm.disabled, 'no reason yet').toBe(true);
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Superseded by SPEC-0039' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(api.run).toHaveBeenCalledWith({ kind: 'withdraw', id: 'SPEC-0001', reason: 'Superseded by SPEC-0039' }));
    unmount();

    const done = render(<TicketActions ticket={detail('SPEC-0002', { status: 'done' })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw…' })).toBeNull();
    done.unmount();

    render(<TicketActions ticket={detail('SPEC-0003', { status: 'withdrawn', archived: true })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw…' })).toBeNull();
  });

  // DC-0018 AC-1
  it('archive is offered only for a done ticket', () => {
    mockCockpit();
    const offered = (overrides: Parameters<typeof detail>[1]) => {
      const { unmount } = render(<TicketActions ticket={detail('SPEC-0001', overrides)} />);
      const found = screen.queryByRole('button', { name: 'Archive…' }) !== null;
      unmount();
      return found;
    };
    expect(offered({ status: 'done' })).toBe(true);
    for (const status of ['proposal', 'design', 'plan', 'implement', 'verify'] as const) {
      expect(offered({ status }), status).toBe(false);
    }
    expect(offered({ status: 'blocked', blockedFrom: 'verify' })).toBe(false);
    expect(offered({ status: 'withdrawn', archived: true })).toBe(false);
    expect(offered({ status: 'done', archived: true })).toBe(false);
  });

  // DC-0018 AC-2
  it('archive needs confirmation and sends one action', async () => {
    const api = mockCockpit();
    render(<TicketActions ticket={detail('SPEC-0001', { title: 'Cockpit tickets', status: 'done' })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Archive…' }));
    expect(screen.getByText('Archive SPEC-0001 — Cockpit tickets?')).toBeTruthy();
    expect(screen.getByText(/specs\/archive and becomes read-only/)).toBeTruthy();
    expect(api.run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Archive ticket' })).toBeNull();
    expect(api.run).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Archive…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive ticket' }));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Archive…' }) as HTMLButtonElement).disabled).toBe(false));
    expect(api.run).toHaveBeenCalledTimes(1);
    expect(api.run).toHaveBeenCalledWith({ kind: 'archive', id: 'SPEC-0001' });
  });

  /** The open ticket SPEC-0001 at `done`, rendered from the store as in the Spec Tickets view. */
  async function openDoneTicket(api: ReturnType<typeof mockCockpit>) {
    api.list.mockResolvedValue({ user: 'Alice', errors: [], tickets: [summary('SPEC-0001', { status: 'done' })] });
    api.get.mockResolvedValue(detail('SPEC-0001', { status: 'done' }));
    await useSpecTicketsStore.getState().load();
    await useSpecTicketsStore.getState().select('SPEC-0001');
    render(<TicketDetail />);
  }

  // DC-0018 AC-5
  it('an archived ticket turns read-only after archiving', async () => {
    const api = mockCockpit();
    await openDoneTicket(api);
    api.list.mockImplementation(async (includeArchived: boolean) => ({
      user: 'Alice', errors: [], tickets: includeArchived ? [summary('SPEC-0001', { status: 'done', archived: true })] : [],
    }));
    api.get.mockResolvedValue(detail('SPEC-0001', { status: 'done', archived: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Archive…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive ticket' }));

    await screen.findByText('Archived tickets are read-only.');
    expect(screen.getByText('archived')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Archive…' })).toBeNull();
  });

  // DC-0018 AC-6
  it('shows why an archive was refused', async () => {
    const api = mockCockpit();
    await openDoneTicket(api);
    api.run.mockResolvedValue({ exitCode: 1, stdout: '', stderr: 'could not move the folder; nothing was changed', awaitingApproval: false });

    fireEvent.click(screen.getByRole('button', { name: 'Archive…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive ticket' }));

    await screen.findByText('exit 1');
    expect(screen.getByText(/nothing was changed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Archive…' })).toBeTruthy();
  });

  it('approve needs confirmation and is hidden unless awaiting', async () => {
    const api = mockCockpit();
    const { unmount } = render(<TicketActions ticket={detail('SPEC-0001')} />);
    expect(screen.queryByRole('button', { name: 'Approve…' })).toBeNull();
    unmount();

    render(<TicketActions ticket={detail('SPEC-0001', { title: 'Cockpit tickets', awaiting: 'proposal' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve…' }));
    expect(screen.getByText('Approve proposal of SPEC-0001 — Cockpit tickets?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.run).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Approve…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm approval' }));
    await waitFor(() => expect(api.run).toHaveBeenCalledTimes(1));
    expect(api.run).toHaveBeenCalledWith({ kind: 'approve', id: 'SPEC-0001' });
  });

  // DC-0011 AC-1
  it('request changes is offered only while awaiting', () => {
    mockCockpit();
    const offered = (overrides: Parameters<typeof detail>[1]) => {
      const { unmount } = render(<TicketActions ticket={detail('SPEC-0001', overrides)} />);
      const found = screen.queryByRole('button', { name: 'Request changes…' }) !== null;
      expect(screen.queryByRole('button', { name: 'Approve…' }) !== null).toBe(found);
      unmount();
      return found;
    };
    expect(offered({ status: 'design', awaiting: 'design' })).toBe(true);
    expect(offered({ status: 'design' })).toBe(false);
    // Blocking keeps `awaiting` in the ticket.
    expect(offered({ status: 'blocked', blockedFrom: 'design', awaiting: 'design' })).toBe(false);
    expect(offered({ status: 'design', awaiting: 'design', archived: true })).toBe(false);
  });

  // DC-0011 AC-2
  it('request changes needs feedback and sends one action', async () => {
    const api = mockCockpit();
    render(<TicketActions ticket={detail('SPEC-0001', { status: 'design', awaiting: 'design' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Request changes…' }));
    const confirm = screen.getByRole('button', { name: 'Send back' }) as HTMLButtonElement;
    const type = (value: string) => fireEvent.change(screen.getByLabelText('Feedback'), { target: { value } });
    expect(confirm.disabled).toBe(true);
    type('  \n ');
    expect(confirm.disabled).toBe(true);
    type('Use one table\ninstead of two');
    fireEvent.click(confirm);
    await waitFor(() => expect(api.run).toHaveBeenCalledTimes(1));
    expect(api.run).toHaveBeenCalledWith({ kind: 'request-changes', id: 'SPEC-0001', feedback: 'Use one table\ninstead of two' });

    // The next request starts empty.
    await waitFor(() => expect((screen.getByRole('button', { name: 'Request changes…' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Request changes…' }));
    expect((screen.getByLabelText('Feedback') as HTMLTextAreaElement).value).toBe('');
  });

  it('keeps the feedback when the request is refused', async () => {
    const api = mockCockpit();
    api.run.mockResolvedValue({ exitCode: 1, stdout: '', stderr: 'set git user.name before requesting changes', awaitingApproval: false });
    render(<TicketActions ticket={detail('SPEC-0001', { status: 'design', awaiting: 'design' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Request changes…' }));
    fireEvent.change(screen.getByLabelText('Feedback'), { target: { value: 'Use one table' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send back' }));
    await screen.findByText('exit 1');
    await waitFor(() => expect((screen.getByRole('button', { name: 'Request changes…' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Request changes…' }));
    expect((screen.getByLabelText('Feedback') as HTMLTextAreaElement).value).toBe('Use one table');
  });
});
