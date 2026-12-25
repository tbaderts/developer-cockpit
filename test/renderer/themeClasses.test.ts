import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

/** DC-0019 AC-7: colours in the views come from the theme, so that they stay readable in each one. */
const ROOT = path.resolve(__dirname, '..', '..', 'src', 'renderer');
const PALETTE =
  /\b(?:bg|text|border(?:-[trblxy])?|ring(?:-offset)?|fill|stroke|from|via|to|divide|outline|decoration|accent|caret|placeholder|shadow)-(?:(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}|white|black)(?:\/\d+)?\b/g;

/** Fixed on purpose. Each entry must still be in use. */
const EXCEPTIONS: Record<string, string[]> = {
  // A terminal: dark in every theme.
  'views/code-generator/OutputConsole.tsx': ['bg-zinc-950', 'text-zinc-300'],
  // Sketches are drawn for white paper.
  'views/storyboards/PresentationMode.tsx': ['bg-white'],
  // Backdrops that dim the page behind a dialog.
  'components/CommandPalette.tsx': ['bg-black/50'],
  'components/ui/dialog.tsx': ['bg-black/80'],
  'views/storyboards/ConflictDialog.tsx': ['bg-black/40'],
};

const sources = (fs.readdirSync(ROOT, { recursive: true }) as string[])
  .map((f) => f.split(path.sep).join('/'))
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')] as const);

describe('theme classes (DC-0019)', () => {
  it('no fixed palette colours outside the exceptions', () => {
    const found = Object.fromEntries(
      sources.map(([f, text]) => [f, [...new Set(text.match(PALETTE) ?? [])].sort()] as const).filter(([, c]) => c.length),
    );
    expect(found).toEqual(EXCEPTIONS);
  });

  it('text uses the readable colours at full strength', () => {
    for (const [f, text] of sources) {
      expect(text.match(/\btext-(?:muted-)?foreground\/\d+/g), f).toBeNull();
      // `primary` is a fill; `link` is its readable counterpart.
      expect(text.match(/\btext-primary\b(?!-)/g), f).toBeNull();
    }
  });

  it('coloured text keeps to the surfaces its contrast is tested on', () => {
    for (const [f, text] of sources) {
      for (const cls of text.match(/(['"`])(?:(?!\1)[^\n])*\1/g) ?? []) {
        const link = /\btext-link\b/.test(cls);
        // On a hovered (accent) surface a link takes the text colour; it never sits on a tint.
        if (link && /hover:bg-accent/.test(cls)) expect(cls, f).toMatch(/hover:text-accent-foreground/);
        if (link) expect(cls, f).not.toMatch(/bg-primary\/\d/);
        expect(cls, f).not.toMatch(/bg-primary\/\d+ ring-/); // selected entries are `accent`
        // Tints behind status text go up to 15 %.
        const tint = /(?<!:)\bbg-(?:success|warning|destructive|info|highlight)\/(\d+)/.exec(cls);
        if (tint && /\btext-(?:success|warning|destructive|info|highlight)\b(?!-)/.test(cls)) expect(Number(tint[1]), `${f}: ${cls}`).toBeLessThanOrEqual(15);
      }
    }
    expect(sources.find(([f]) => f.endsWith('ui/tabs.tsx'))![1]).toMatch(/data-\[state=active\]:bg-accent /);
    // These badges sit on rows that can be selected, so they bring their own surface.
    const badges = sources.find(([f]) => f.endsWith('git-overview/ChangedFiles.tsx'))![1];
    expect(badges.match(/className: 'bg-card text-/g)).toHaveLength(8);
    expect(badges).not.toMatch(/bg-(?:success|warning|destructive|info|highlight|muted-foreground)\/\d/);
  });

  it('row hovers are visible on cards, and controls share one focus ring', () => {
    for (const [f, text] of sources) {
      expect(text.match(/hover:bg-muted\b/g), f).toBeNull();
      expect(text.match(/hover:bg-accent\/(?!60\b)\d+/g), f).toBeNull();
      expect(text.match(/focus(?:-visible)?:ring-1\b/g), f).toBeNull();
    }
  });
});
