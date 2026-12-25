import { create } from 'zustand';
import type { CockpitConfig } from '@shared/types/config';
import { DEFAULT_CONFIG, THEMES, themeSetting, type ThemeId, type ThemeSetting } from '@shared/types/config';
import { setKbBundlePrefix } from '@shared/kbPath';

interface ConfigState {
  config: CockpitConfig;
  loaded: boolean;
  loading: boolean;
  /** The desktop prefers dark; decides the theme while the setting is System. */
  desktopDark: boolean;
  loadConfig: () => Promise<void>;
  saveConfig: (config: CockpitConfig) => Promise<void>;
  setTheme: (theme: ThemeSetting) => void;
}

type ThemeState = Pick<ConfigState, 'config' | 'desktopDark'>;

function activeTheme({ config, desktopDark }: ThemeState): (typeof THEMES)[number] {
  const setting = themeSetting(config.general.theme);
  const id: ThemeId = setting === 'system' ? (desktopDark ? 'dark' : 'light') : setting;
  return THEMES.find((t) => t.id === id)!;
}

/** Whether the theme in use is dark-based: for editors and diagrams, which only know light and dark. */
export const isDarkTheme = (state: ThemeState): boolean => activeTheme(state).base === 'dark';

/** Puts the theme on the document: its colours through `data-theme`, its base through the class. */
function applyTheme(state: ThemeState): void {
  const root = document.documentElement;
  const theme = activeTheme(state);
  root.classList.remove('light', 'dark');
  root.classList.add(theme.base);
  root.dataset.theme = theme.id;
}

export const useConfigStore = create<ConfigState>((set, get) => ({
  config: DEFAULT_CONFIG,
  loaded: false,
  loading: false,
  desktopDark: false,

  loadConfig: async () => {
    watchDesktop();
    set({ loading: true });
    try {
      const config = await window.cockpit.config.load();
      setKbBundlePrefix(config.knowledgeBase.rootPath, config.knowledgeBase.additionalRoots);
      set({ config, loaded: true, loading: false });
    } catch {
      set({ loaded: true, loading: false });
    }
  },

  saveConfig: async (config: CockpitConfig) => {
    try {
      await window.cockpit.config.save(config);
      setKbBundlePrefix(config.knowledgeBase.rootPath, config.knowledgeBase.additionalRoots);
      set({ config });
    } catch (err) {
      console.error('Failed to save config:', err);
    }
  },

  setTheme: (theme) => {
    const config = { ...get().config, general: { ...get().config.general, theme } };
    get().saveConfig(config);
  },
}));

// The document follows every change of the setting or the desktop's preference.
useConfigStore.subscribe((state, before) => {
  if (state.config !== before.config || state.loaded !== before.loaded || state.desktopDark !== before.desktopDark) applyTheme(state);
});

let watching = false;
/** Reads the desktop's light or dark preference and follows its changes. */
function watchDesktop(): void {
  const query = window.matchMedia?.('(prefers-color-scheme: dark)');
  useConfigStore.setState({ desktopDark: query?.matches ?? false });
  if (!query || watching) return;
  watching = true;
  query.addEventListener?.('change', (e) => useConfigStore.setState({ desktopDark: e.matches }));
}
