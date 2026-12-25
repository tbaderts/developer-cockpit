import * as fs from 'fs';
import * as path from 'path';

/** Reads the themes' colours from the stylesheet and measures them (DC-0019). */
export const CSS_FILE = path.join(__dirname, '..', '..', 'src', 'renderer', 'styles', 'globals.css');
export const CSS = fs.readFileSync(CSS_FILE, 'utf8');

const colours = (block: string): Record<string, string> =>
  Object.fromEntries([...block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1], m[2].toLowerCase()]));

const block = (start: RegExp): string => start.exec(CSS)?.[1] ?? '';

/** The colours Tailwind knows, with the values used before a theme is applied. */
export const declaredColours = () => colours(block(/@theme\s*\{([^}]*)\}/));
export const themeBlock = (id: string) => block(new RegExp(`\\[data-theme='${id}'\\]\\s*\\{([^}]*)\\}`));
export const themeColours = (id: string) => colours(themeBlock(id));

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `top` at `alpha` over `under`, as `bg-<colour>/<alpha>` paints it. */
export function over(top: string, under: string, alpha: number): string {
  const [t, u] = [channels(top), channels(under)];
  return `#${t.map((c, i) => Math.round(c * alpha + u[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
}
