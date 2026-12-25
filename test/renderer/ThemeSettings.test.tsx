// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SettingsView } from '../../src/renderer/views/settings/SettingsView';
import { useConfigStore } from '../../src/renderer/stores/config';
import { DEFAULT_CONFIG, THEMES, type CockpitConfig } from '../../src/shared/types/config';

/** DC-0019 AC-1: choosing a theme in Settings. */
describe('theme setting (DC-0019)', () => {
  const save = vi.fn(async (_c: CockpitConfig) => {});
  beforeEach(() => {
    (window as unknown as { cockpit: unknown }).cockpit = { config: { save, load: vi.fn(async () => DEFAULT_CONFIG) } };
  });
  afterEach(() => {
    cleanup();
    save.mockClear();
    useConfigStore.setState(useConfigStore.getInitialState(), true);
  });
  const openList = async () => {
    fireEvent.keyDown(screen.getByLabelText('Theme'), { key: 'Enter' });
    return screen.findAllByRole('option');
  };

  it('offers every theme with colour samples', async () => {
    render(<SettingsView />);
    const options = await openList();
    expect(options.map((o) => o.textContent)).toEqual(['Light', 'Dark', 'Matador', 'Jurassic', 'Abyss', 'Sandstone', 'System']);
    THEMES.forEach((t, i) => {
      const swatch = within(options[i]).getByTestId('theme-swatch');
      expect(swatch.dataset.theme).toBe(t.id);
      expect(swatch.getAttribute('aria-hidden')).toBe('true');
      expect([...swatch.children].map((c) => c.className.match(/bg-\w+/)?.[0])).toEqual(['bg-background', 'bg-card', 'bg-primary']);
    });
    expect(within(options[6]).queryByTestId('theme-swatch')).toBeNull();
  });

  it.each(THEMES.map((t) => [t.label, t.id, t.base] as const))('applies and saves the picked theme (%s)', async (label, id, base) => {
    useConfigStore.setState({ config: { ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, theme: 'system' } } });
    render(<SettingsView />);
    const option = (await openList()).find((o) => o.textContent === label)!;
    fireEvent.keyDown(option, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0].general.theme).toBe(id);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe(id));
    expect(document.documentElement.classList.contains(base)).toBe(true);
  });

  it('shows Dark for an unknown saved value, and saves it as Dark', async () => {
    useConfigStore.setState({ config: { ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, theme: 'volcano' as never } } });
    render(<SettingsView />);
    expect(screen.getByLabelText('Theme').textContent).toContain('Dark');
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0].general.theme).toBe('dark');
  });
});
