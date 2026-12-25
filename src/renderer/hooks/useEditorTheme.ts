import { isDarkTheme, useConfigStore } from '@/stores/config';

/** The Monaco theme that goes with the cockpit's theme (DC-0019); re-renders when either changes. */
export function useEditorTheme(): 'vs-dark' | 'light' {
  return useConfigStore((s) => (isDarkTheme(s) ? 'vs-dark' : 'light'));
}
