// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, THEMES, themeSetting, type CockpitConfig } from '../../src/shared/types/config';

/** DC-0019: which theme the document carries for a setting and a desktop preference. */

const withTheme = (theme: unknown): CockpitConfig =>
  ({ ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, theme, fontSize: 18 } }) as CockpitConfig;

/** A desktop whose light/dark preference can change. */
function desktop(dark: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = [];
  const query = { matches: dark, addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.push(l) };
  vi.stubGlobal('matchMedia', () => query);
  return (matches: boolean) => {
    query.matches = matches;
    listeners.forEach((l) => l({ matches }));
  };
}

async function load(theme: unknown) {
  (window as unknown as { cockpit: unknown }).cockpit = { config: { load: vi.fn(async () => withTheme(theme)), save: vi.fn(async () => {}) } };
  const { useConfigStore, isDarkTheme } = await import('../../src/renderer/stores/config');
  await useConfigStore.getState().loadConfig();
  return { store: useConfigStore, isDark: () => isDarkTheme(useConfigStore.getState()) };
}

const root = document.documentElement;
const base = () => ['light', 'dark'].filter((c) => root.classList.contains(c));

describe('theme store (DC-0019)', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    root.removeAttribute('data-theme');
    root.className = '';
  });

  it('applies the saved theme', async () => {
    desktop(false);
    expect(THEMES.map((t) => t.id)).toEqual(['light', 'dark', 'matador', 'jurassic', 'abyss', 'sandstone']);
    const { store, isDark } = await load('light');
    for (const t of THEMES) {
      await store.getState().saveConfig(withTheme(t.id));
      expect(root.dataset.theme).toBe(t.id);
      expect(base()).toEqual([t.base]);
      expect(isDark()).toBe(t.base === 'dark');
    }
  });

  it.each([['volcano'], ['dark light'], [''], [7], [null], [undefined], [{}], ['toString']])(
    'falls back to dark for an unknown or malformed value (%j)',
    async (value) => {
      desktop(false);
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { store, isDark } = await load(value);
      expect(themeSetting(value)).toBe('dark');
      expect(root.dataset.theme).toBe('dark');
      expect(base()).toEqual(['dark']);
      expect(isDark()).toBe(true);
      expect(store.getState().config.general.fontSize).toBe(18);
      expect(error).not.toHaveBeenCalled();
    },
  );

  it('follows the desktop only with System', async () => {
    const change = desktop(false);
    const { store, isDark } = await load('system');
    expect([root.dataset.theme, base(), isDark()]).toEqual(['light', ['light'], false]);
    change(true);
    expect([root.dataset.theme, base(), isDark()]).toEqual(['dark', ['dark'], true]);

    await store.getState().saveConfig(withTheme('sandstone'));
    change(false);
    change(true);
    expect([root.dataset.theme, base(), isDark()]).toEqual(['sandstone', ['light'], false]);
  });

  it('treats a desktop without a preference as light', async () => {
    vi.stubGlobal('matchMedia', undefined);
    await load('system');
    expect(root.dataset.theme).toBe('light');
  });
});
