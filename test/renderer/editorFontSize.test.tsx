// @vitest-environment jsdom
import React from 'react';
import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { FilePreview } from '../../src/renderer/views/file-explorer/FilePreview';
import { DocumentEditor } from '../../src/renderer/views/spec-tickets/DocumentEditor';
import { useConfigStore } from '../../src/renderer/stores/config';
import { useDocEditorStore } from '../../src/renderer/stores/docEditor';
import { useSpecTicketsStore } from '../../src/renderer/stores/specTickets';
import { DEFAULT_CONFIG, type CockpitConfig } from '../../src/shared/types/config';
import { detail, mockCockpit } from './ticket-fixtures';

/** DC-0009: the Monaco editors use the General → Font Size setting. */

// Monaco needs a real browser; the mock records the options each render passes.
const seen: Array<{ fontSize?: unknown }> = [];
vi.mock('@monaco-editor/react', () => ({
  loader: { config: () => {} },
  default: ({ options }: { options?: { fontSize?: unknown } }) => {
    seen.push(options ?? {});
    return <textarea aria-label="Document text" readOnly />;
  },
}));

const withFontSize = (fontSize: unknown): CockpitConfig =>
  ({ ...DEFAULT_CONFIG, general: { ...DEFAULT_CONFIG.general, fontSize } }) as CockpitConfig;
const lastFontSize = () => seen[seen.length - 1]?.fontSize;

describe('editor font size (DC-0009)', () => {
  afterEach(() => {
    cleanup();
    seen.length = 0;
    useConfigStore.setState(useConfigStore.getInitialState(), true);
    useDocEditorStore.getState().close();
    useSpecTicketsStore.setState(useSpecTicketsStore.getInitialState(), true);
  });

  it('FilePreview and DocumentEditor pass the configured font size', () => {
    window.matchMedia ??= (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    useConfigStore.setState({ config: withFontSize(18) });
    render(<FilePreview path="a/b.ts" content={{ ok: true, value: 'x' }} loading={false} />);
    expect(lastFontSize()).toBe(18);
    cleanup();

    useConfigStore.setState({ config: withFontSize(30) });
    render(<FilePreview path="a/b.ts" content={{ ok: true, value: 'x' }} loading={false} />);
    expect(lastFontSize()).toBe(14);
    cleanup();

    mockCockpit();
    useConfigStore.setState({ config: withFontSize(18) });
    useSpecTicketsStore.setState({ selectedId: 'SPEC-0001', detail: detail('SPEC-0001'), tickets: [detail('SPEC-0001')] });
    useDocEditorStore.getState().open('SPEC-0001', 'proposal', 'base');
    render(<DocumentEditor />);
    expect(lastFontSize()).toBe(18);
  });

  it('a saved font size reaches a mounted editor', async () => {
    window.matchMedia ??= (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    (window as unknown as { cockpit: unknown }).cockpit = { config: { save: vi.fn(async () => {}) } };
    useConfigStore.setState({ config: withFontSize(14) });
    render(<FilePreview path="a/b.ts" content={{ ok: true, value: 'x' }} loading={false} />);
    expect(lastFontSize()).toBe(14);

    await act(() => useConfigStore.getState().saveConfig(withFontSize(20)));
    expect(lastFontSize()).toBe(20);
  });

  it('every Monaco editor takes its font size from the setting', () => {
    const root = path.resolve(__dirname, '..', '..', 'src', 'renderer');
    const files = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? files(p) : /\.tsx?$/.test(e.name) ? [p] : [];
      });
    const editors = files(root).filter((f) => /<Editor\b/.test(fs.readFileSync(f, 'utf8')));
    expect(editors.map((f) => path.basename(f)).sort()).toEqual(
      ['DocumentEditor.tsx', 'FilePreview.tsx', 'RequestPanel.tsx', 'SpecEditor.tsx', 'StepEditor.tsx', 'StoryEditor.tsx'],
    );
    for (const f of editors) {
      const text = fs.readFileSync(f, 'utf8');
      expect(text, path.basename(f)).toMatch(/useEditorFontSize\(\)/);
      expect(text, path.basename(f)).not.toMatch(/fontSize:\s*\d/);
      // The hook's value is passed into the editor's options (shorthand `fontSize` or `fontSize: fontSize`).
      expect(text, path.basename(f)).toMatch(/options=\{\{[^]*?[{,\s]fontSize(\s*:\s*fontSize)?\s*[,}]/);
    }
  });
});
