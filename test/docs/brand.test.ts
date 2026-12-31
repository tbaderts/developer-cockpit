import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/** DC-0021: one mark and one lettering in every logo file, self-contained. */

const REPO = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const NAMED = ['banner', 'logo-dark', 'logo-light', 'link-preview'].map((n) => `spec/images/${n}.svg`);
/** The logo inside the app (DC-0022). */
const COMPONENT = 'src/renderer/components/Logo.tsx';
const ALL = [...NAMED, 'spec/images/icon.svg'];

/** The `d` of every filled path: the letters. The mark's own paths are stroked. */
const lettering = (svg: string) => [...svg.matchAll(/<path d="([^"]+)" fill="#[0-9a-f]{6}"\/>/g)].map((m) => m[1]);

/** A path without position and scale: its commands, and its points relative to the first, in units of its width. */
function shape(d: string): { commands: string; points: number[] } {
  const points: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) ?? []).map(Number);
    if (cmd === 'H') points.push([(x = n[0]), y]);
    else if (cmd === 'V') points.push([x, (y = n[0])]);
    else for (let i = 0; i < n.length; i += 2) points.push([(x = n[i]), (y = n[i + 1])]);
  }
  const xs = points.map((p) => p[0]);
  const width = Math.max(...xs) - Math.min(...xs);
  return {
    commands: d.replace(/[^A-Z]/g, ''),
    points: points.flatMap(([px, py]) => [(px - points[0][0]) / width, (py - points[0][1]) / width]),
  };
}

describe('the logo files (DC-0021)', () => {
  it('the name is the same outlines everywhere', () => {
    const words = NAMED.map((f) => lettering(read(f)).slice(0, 2).map(shape));
    expect(words[0]).toHaveLength(2);
    words.forEach((pair, f) => {
      expect(pair.map((w) => w.commands), NAMED[f]).toEqual(words[0].map((w) => w.commands));
      pair.forEach((w, i) => {
        const furthest = Math.max(...w.points.map((v, k) => Math.abs(v - words[0][i].points[k])));
        expect(furthest, NAMED[f]).toBeLessThan(0.002);
      });
    });
    for (const f of NAMED) {
      for (const [, text] of read(f).matchAll(/<text[^>]*>([^<]*)</g)) expect(text, f).not.toMatch(/developer cockpit/i);
    }
  });

  it('the mark is the same drawing everywhere', () => {
    // The white arc, the accent arc, the chevron and the cursor.
    const mark = ['M12.85 52.07A25 25 0 0 1 41.37 12.82', 'M50.58 19.27A25 25 0 0 1 51.15 52.07', 'M23 27L32 36L23 45', 'M37 45H45'];
    for (const f of [...ALL, COMPONENT]) for (const part of mark) expect(read(f), f).toContain(`<path d="${part}"`);
  });

  it("the app's lettering is the logo's", () => {
    const words = lettering(read('spec/images/logo-dark.svg'));
    expect(words).toHaveLength(2);
    for (const d of words) expect(read(COMPONENT)).toContain(`<path d="${d}"`);
  });

  it('every logo file is titled and self-contained', () => {
    for (const f of ALL) {
      expect(read(f), f).toMatch(/<title>[^<]*Developer Cockpit[^<]*<\/title>/);
      expect(read(f), f).not.toMatch(/<(image|script|style|use|foreignObject)\b|@font-face|@import|url\(|href\s*=/i);
    }
  });

  it('the mark fills the app icon', () => {
    // DC-0022: readable at 16 pixels. The mark's box in its own 64 × 64 units, strokes included.
    const mark = { left: 4.5, right: 59.5, top: 8.5, bottom: 54.6 };
    const [, x, y, scale] = read('spec/images/icon.svg').match(/translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)/)!.map(Number);
    expect((mark.right - mark.left) * scale).toBeGreaterThanOrEqual(0.7 * 1024);
    expect(Math.min(x + mark.left * scale, y + mark.top * scale)).toBeGreaterThan(0);
    expect(Math.max(x + mark.right * scale, y + mark.bottom * scale)).toBeLessThan(1024);
  });

  it('the link preview is 1280 × 640', () => {
    expect(read('spec/images/link-preview.svg')).toMatch(/^<svg [^>]*viewBox="0 0 1280 640" width="1280" height="640"/);
  });

  it('the README opens with the banner', () => {
    const [first] = read('README.md').match(/<img\b[^>]*>|!\[[^\]]*\]\([^)]*\)/) ?? [''];
    expect(first).toContain('src="spec/images/banner.svg"');
    expect(first).toContain('alt="Developer Cockpit: a desktop workbench for spec-driven development"');
  });
});
