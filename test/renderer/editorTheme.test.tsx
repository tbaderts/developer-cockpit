// @vitest-environment jsdom
import React from 'react';
import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { FilePreview } from '../../src/renderer/views/file-explorer/FilePreview';
import { useConfigStore } from '../../src/renderer/stores/config';
import { DEFAULT_CONFIG, THEMES, type ThemeSetting } from '../../src/shared/types/config';

/** DC-0019 AC-6: the Monaco editors are light or dark with the cockpit's theme. */
const seen: unknown[] = [];
vi.mock('@monaco-editor/react', () => ({
  loader: { config: () => {} },
  default: ({ theme }: { theme?: unknown }) => {
    seen.push(theme);
    return <textarea readOnly />;
  },
}));
const set = (theme: ThemeSetting) => useConfigStore.setState({ config: { ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, theme } } });

describe('editor theme (DC-0019)', () => {
  afterEach(() => {
    cleanup();
    useConfigStore.setState(useConfigStore.getInitialState(), true);
  });

  it('a mounted editor follows the theme and, with System, the desktop', () => {
    render(<FilePreview path="a/b.ts" content={{ ok: true, value: 'x' }} loading={false} />);
    for (const t of THEMES) {
      act(() => set(t.id));
      expect(seen.at(-1), t.id).toBe(t.base === 'dark' ? 'vs-dark' : 'light');
    }
    act(() => set('system'));
    expect(seen.at(-1)).toBe('light');
    act(() => useConfigStore.setState({ desktopDark: true }));
    expect(seen.at(-1)).toBe('vs-dark');
  });

  it('every editor takes its theme from the hook', () => {
    const root = path.resolve(__dirname, '..', '..', 'src', 'renderer');
    const editors = (fs.readdirSync(root, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')])
      .filter(([, text]) => /<Editor\b/.test(text));
    expect(editors).toHaveLength(6);
    for (const [f, text] of editors) {
      expect(text, f).toMatch(/const editorTheme = useEditorTheme\(\)/);
      expect(text, f).toMatch(/theme=\{editorTheme\}/);
      expect(text, f).not.toContain('vs-dark');
    }
  });
});
