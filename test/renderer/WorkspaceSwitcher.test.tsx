// @vitest-environment jsdom
// The workspace selector in the status bar (SPEC-0086): each repository with its GitHub repo,
// switching after a confirmation, unavailable ones disabled.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkspaceSwitcher } from '../../src/renderer/components/layout/WorkspaceSwitcher';
import { useConfigStore } from '../../src/renderer/stores/config';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';
import type { WorkspaceEntry } from '../../src/shared/types/workspaces';

const W = (o: Partial<WorkspaceEntry> & { path: string; name: string }): WorkspaceEntry => ({
  repo: '', available: true, saved: true, current: false, ...o,
});
const LIST: WorkspaceEntry[] = [
  W({ path: 'C:/ws/shop', name: 'Shop', repo: 'acme/shop', current: true, saved: false }),
  W({ path: 'C:/ws/developer-cockpit', name: 'Developer Cockpit', repo: 'tbaderts/developer-cockpit' }),
  W({ path: 'C:/ws/knowledge-server', name: 'Knowledge Server', repo: 'tbaderts/knowledge-server', saved: false }),
  W({ path: 'C:/ws/old-project', name: 'old-project', available: false }),
];

function setup(select = vi.fn(async () => ({ ok: true }))) {
  useConfigStore.setState({ config: { ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, workspaceRoot: 'C:/ws/shop' } } });
  const list = vi.fn(async () => LIST);
  (window as unknown as { cockpit: Record<string, unknown> }).cockpit = { workspaces: { list, select } };
  render(<WorkspaceSwitcher />);
  return { list, select };
}

const open = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Workspace/ }));
  return screen.findByRole('dialog', { name: 'Switch workspace' });
};

describe('WorkspaceSwitcher (SPEC-0086)', () => {
  afterEach(() => {
    cleanup();
    useConfigStore.setState(useConfigStore.getInitialState(), true);
  });

  it('shows each workspace with its repo and switches after confirming (SPEC-0086 AC-6)', async () => {
    const { select } = setup();
    const panel = await open();
    // the trigger names the current project once the list is loaded
    expect(screen.getByRole('button', { name: /Workspace/ }).textContent).toContain('Shop');

    const cockpit = within(panel).getByRole('button', { name: /Developer Cockpit/ });
    expect(cockpit.textContent).toContain('tbaderts/developer-cockpit');
    expect(cockpit.getAttribute('title')).toBe('C:/ws/developer-cockpit');
    expect(within(panel).getByRole('button', { name: /Knowledge Server/ }).textContent).toContain('tbaderts/knowledge-server');
    // the current one is marked and cannot be picked
    const current = within(panel).getByRole('button', { name: /Shop/ });
    expect(current.textContent).toContain('current');
    expect((current as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(cockpit);
    expect(select).not.toHaveBeenCalled(); // not before confirming
    expect(within(panel).getByText('Switch to Developer Cockpit? The view reloads on it.')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Switch' }));
    expect(select).toHaveBeenCalledWith('C:/ws/developer-cockpit');
    // DC-0002 review: on success the panel closes rather than waiting on the reload
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Switch workspace' })).toBeNull());
  });

  it('cancelling the confirmation does not switch', async () => {
    const { select } = setup();
    const panel = await open();
    fireEvent.click(within(panel).getByRole('button', { name: /Knowledge Server/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(within(panel).queryByText(/The view reloads on it/)).toBeNull();
    expect(select).not.toHaveBeenCalled();
  });

  it('unavailable workspaces cannot be picked (SPEC-0086 AC-7)', async () => {
    const { select } = setup();
    const panel = await open();
    const gone = within(panel).getByRole('button', { name: /old-project/ });
    expect((gone as HTMLButtonElement).disabled).toBe(true);
    expect(gone.textContent).toContain('unavailable');
    fireEvent.click(gone);
    expect(within(panel).queryByText(/The view reloads on it/)).toBeNull();
    expect(select).not.toHaveBeenCalled();
  });

  it('shows an error when the switch call itself fails (review)', async () => {
    setup(vi.fn(async () => {
      throw new Error('IPC down');
    }));
    const panel = await open();
    fireEvent.click(within(panel).getByRole('button', { name: /Developer Cockpit/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Switch' }));
    expect(await within(panel).findByText('Could not switch: IPC down')).toBeTruthy();
  });

  it('shows why a switch was refused', async () => {
    setup(vi.fn(async () => ({ ok: false, code: 'unavailable', message: 'C:/ws/developer-cockpit no longer exists.' })));
    const panel = await open();
    fireEvent.click(within(panel).getByRole('button', { name: /Developer Cockpit/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Switch' }));
    expect(await within(panel).findByText('C:/ws/developer-cockpit no longer exists.')).toBeTruthy();
  });
});
