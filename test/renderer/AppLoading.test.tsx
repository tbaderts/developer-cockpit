// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// The views and the editor are not needed: the app is still loading.
vi.mock('../../src/renderer/components/layout/ContentArea', () => ({ ContentArea: () => null }));
vi.mock('../../src/renderer/components/CommandPalette', () => ({ CommandPalette: () => null }));
vi.mock('../../src/renderer/lib/monaco', () => ({}));
import { App } from '../../src/renderer/App';
import { useConfigStore } from '../../src/renderer/stores/config';

beforeEach(() => {
  (window as unknown as { cockpit: unknown }).cockpit = { events: { subscribe: () => () => {} } };
  useConfigStore.setState({ loaded: false, loadConfig: async () => {} });
});

afterEach(() => {
  cleanup();
  useConfigStore.setState(useConfigStore.getInitialState(), true);
  delete (window as unknown as { cockpit?: unknown }).cockpit;
});

/** DC-0022 AC-3 */
it('shows the logo while the settings load', () => {
  render(<App />);
  expect(screen.getByRole('img', { name: 'Developer Cockpit' })).toBeTruthy();
  expect(screen.getByText('Loading...')).toBeTruthy();
});
