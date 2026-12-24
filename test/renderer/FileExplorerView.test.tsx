// @vitest-environment jsdom
// The File Explorer says why a path is refused (DC-0017).
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FsEntry, FsFailure } from '../../src/shared/types/fs';
import { useConfigStore } from '../../src/renderer/stores/config';

vi.mock('@monaco-editor/react', () => ({ loader: { config: () => {} }, default: ({ value }: { value: string }) => <pre data-testid="editor">{value}</pre> }));
vi.mock('@/lib/monaco', () => ({}));
import { FileExplorerView } from '../../src/renderer/views/file-explorer/FileExplorerView';

const OUTSIDE: FsFailure = { ok: false, code: 'outside-workspace', message: 'This path is outside the workspace.' };
const entry = (name: string, isDirectory = false): FsEntry => ({ name, path: `/ws/${name}`, isDirectory, isFile: !isDirectory, extension: '', size: 0 });
const fs = { readDir: vi.fn(), readFile: vi.fn(), stat: vi.fn() };

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const { config } = useConfigStore.getState();
  useConfigStore.setState({ config: { ...config, general: { ...config.general, workspaceRoot: '/ws' } } });
  (window as unknown as { cockpit: unknown }).cockpit = { fs };
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  useConfigStore.setState(useConfigStore.getInitialState(), true);
});

describe('File Explorer', () => {
  it('says that a file is outside the workspace, and shows the next file normally', async () => {
    fs.readDir.mockResolvedValue({ ok: true, value: [entry('link.txt'), entry('a.md')] });
    fs.readFile.mockImplementation(async (p: string) => (p === '/ws/a.md' ? { ok: true, value: 'inside' } : OUTSIDE));
    render(<FileExplorerView />);

    fireEvent.click(await screen.findByText('a.md'));
    expect((await screen.findByTestId('editor')).textContent).toBe('inside');
    fireEvent.click(screen.getByText('link.txt'));
    expect((await screen.findByRole('alert')).textContent).toBe('This path is outside the workspace.');
    expect(screen.queryByTestId('editor')).toBeNull();
    fireEvent.click(screen.getByText('a.md'));
    expect((await screen.findByTestId('editor')).textContent).toBe('inside');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the tree shows why a folder is refused', async () => {
    fs.readDir.mockImplementation(async (p: string) => (p === '/ws' ? { ok: true, value: [entry('sub', true)] } : OUTSIDE));
    render(<FileExplorerView />);
    fireEvent.click(await screen.findByText('sub'));
    expect((await screen.findByRole('alert')).textContent).toBe('This path is outside the workspace.');
    // It may work next time, so opening the folder again asks again.
    fs.readDir.mockResolvedValue({ ok: true, value: [entry('sub/new.md')] });
    fireEvent.click(screen.getByText('sub'));
    fireEvent.click(screen.getByText('sub'));
    expect(await screen.findByText('sub/new.md')).toBeTruthy();
  });

  it('the root folder: empty, or the reason it cannot be read', async () => {
    fs.readDir.mockResolvedValueOnce({ ok: true, value: [] });
    render(<FileExplorerView />);
    expect(await screen.findByText('Empty directory')).toBeTruthy();
    cleanup();
    fs.readDir.mockResolvedValueOnce({ ok: false, code: 'unreadable', message: 'EACCES: permission denied' });
    render(<FileExplorerView />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('EACCES: permission denied'));
  });
});
