// @vitest-environment jsdom
// Settings → Source Control → CI token (DC-0003 AC-6): write-only, encrypted by the main process.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CiTokenSection } from '../../src/renderer/views/settings/CiTokenSection';
import type { CiTokenStatus } from '../../src/shared/types/ci';

const TOKEN = 'ghp_typedIntoSettings0123456789abcdef';

function install(initial: CiTokenStatus, setResult: unknown = { ok: true }) {
  let current = initial;
  const token = {
    status: vi.fn(async () => current),
    set: vi.fn(async () => {
      if ((setResult as { ok: boolean }).ok) current = { ...current, saved: true, source: 'token' };
      return setResult;
    }),
    clear: vi.fn(async () => {
      current = { ...current, saved: false, source: 'none' };
      return { ok: true };
    }),
  };
  (window as unknown as { cockpit: unknown }).cockpit = { ci: { token } };
  return token;
}

afterEach(cleanup);

describe('CiTokenSection (DC-0003 AC-6)', () => {
  it('saves and clears the token and shows its source', async () => {
    const token = install({ saved: false, source: 'gh', encryptionAvailable: true });
    render(<CiTokenSection />);
    expect((await screen.findByTestId('ci-token-source')).textContent).toContain('gh CLI');

    const input = screen.getByLabelText('GitHub token') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.change(input, { target: { value: TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Save GitHub token' }));
    await waitFor(() => expect(token.set).toHaveBeenCalledWith(TOKEN));
    expect(input.value).toBe(''); // never kept in the form
    await waitFor(() => expect(screen.getByTestId('ci-token-source').textContent).toContain('saved token'));
    expect(document.body.textContent).not.toContain(TOKEN);

    fireEvent.click(screen.getByRole('button', { name: 'Clear GitHub token' }));
    await waitFor(() => expect(token.clear).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('ci-token-source').textContent).toContain('no token'));
  });

  it('shows why a token was refused', async () => {
    install({ saved: false, source: 'none', encryptionAvailable: true }, { ok: false, code: 'invalid', message: 'The token must be 1–4096 characters on one line.' });
    render(<CiTokenSection />);
    await screen.findByTestId('ci-token-source');
    fireEvent.change(screen.getByLabelText('GitHub token'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save GitHub token' }));
    expect((await screen.findByTestId('ci-token-error')).textContent).toContain('1–4096');
  });

  it('warns when OS encryption is unavailable', async () => {
    install({ saved: false, source: 'none', encryptionAvailable: false });
    render(<CiTokenSection />);
    expect(await screen.findByText(/OS encryption is unavailable/)).toBeTruthy();
  });
});
