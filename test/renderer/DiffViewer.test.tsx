// @vitest-environment jsdom
// An empty diff says why (DC-0017).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGitStore } from '../../src/renderer/stores/git';
import { DiffViewer } from '../../src/renderer/views/git-overview/DiffViewer';

vi.mock('../../src/renderer/hooks/useEventBus', () => ({ useEventBus: () => {} }));
import { GitOverviewView } from '../../src/renderer/views/git-overview/GitOverviewView';

afterEach(() => {
  cleanup();
  useGitStore.setState(useGitStore.getInitialState(), true);
});

describe('DiffViewer', () => {
  it('shows the reason', () => {
    render(<DiffViewer diff="" message="Invalid commit: --output=x" />);
    expect(screen.getByText('Invalid commit: --output=x')).toBeTruthy();
  });

  it('asks for a selection without a reason, and shows a diff', () => {
    render(<DiffViewer diff={null} />);
    expect(screen.getByText('Select a commit or file to view its diff')).toBeTruthy();
    cleanup();
    render(<DiffViewer diff="+added" />);
    expect(screen.getByText('+added')).toBeTruthy();
  });

  it('Git Overview passes the reason and the diff of a commit on', async () => {
    const commit = { hash: 'abcdef1234', author: 'A', date: '2026-01-01', message: 'root commit', refs: '' };
    const getDiff = vi.fn(async () => ({ raw: '', files: [], message: 'fatal: bad revision' }) as { raw: string; files: []; message?: string });
    (window as unknown as { cockpit: unknown }).cockpit = {
      ci: { runs: async () => ({ ok: false, code: 'no-remote', message: '' }) },
      git: {
        getStatus: async () => ({ branch: 'main', tracking: null, ahead: 0, behind: 0, clean: true, detached: false, staged: [], unstaged: [], untracked: [], conflicted: [] }),
        getLog: async () => [commit], getBranches: async () => [], getDiff,
      },
    };
    render(<GitOverviewView />);
    fireEvent.click(await screen.findByText('root commit'));
    expect(await screen.findByText('fatal: bad revision')).toBeTruthy();
    getDiff.mockResolvedValue({ raw: '+line', files: [] });
    fireEvent.click(screen.getByText('root commit'));
    expect(await screen.findByText('+line')).toBeTruthy();
  });
});
