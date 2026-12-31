import { describe, expect, it } from 'vitest';
import { THEMES } from '../../src/shared/types/config';
import { contrast, declaredColours, over, themeBlock, themeColours } from './themeCss';

/** DC-0019 AC-3 and AC-4: every theme is readable and its surfaces are distinct. */
const STATUS = ['success', 'warning', 'destructive', 'info', 'highlight'];

describe.each(THEMES.map((t) => [t.id, t.base] as const))('theme colours (%s)', (id, base) => {
  const c = themeColours(id);
  const atLeast = (min: number, text: string, surface: string, label: string) =>
    expect(contrast(text, surface), `${id}: ${label}`).toBeGreaterThanOrEqual(min);

  it(`defines every colour (${id})`, () => {
    const names = Object.keys(declaredColours()).sort();
    expect(names).toContain('link');
    expect(Object.keys(c).sort()).toEqual(names);
    expect(themeBlock(id)).toContain(`color-scheme: ${base};`);
    if (id === 'light') expect(c).toEqual(declaredColours());
  });

  it(`text contrast (${id})`, () => {
    for (const s of ['background', 'card', 'popover', 'muted', 'accent']) {
      atLeast(4.5, c.foreground, c[s], `foreground on ${s}`);
      atLeast(4.5, c['muted-foreground'], c[s], `muted-foreground on ${s}`);
    }
    atLeast(4.5, c['muted-foreground'], c.sidebar, 'muted-foreground on sidebar');
    for (const s of ['card', 'popover', 'secondary', 'accent', 'sidebar', 'sidebar-accent', 'primary', 'destructive', 'warning']) {
      atLeast(4.5, c[`${s}-foreground`], c[s], `${s}-foreground on ${s}`);
    }
    // Filled buttons turn 90 % opaque on hover.
    for (const s of ['primary', 'destructive', 'warning']) {
      atLeast(4.5, c[`${s}-foreground`], over(c[s], c.background, 0.9), `${s}-foreground on hovered ${s}`);
    }
    // Badges for neutral states sit on a tint of the muted text colour.
    for (const s of ['background', 'card']) atLeast(4.5, c['muted-foreground'], over(c['muted-foreground'], c[s], 0.15), `muted-foreground on its tint on ${s}`);
    for (const text of ['link', ...STATUS]) {
      // Selected rows and hovered entries are `accent`; links change to the text colour there.
      if (text !== 'link') atLeast(4.5, c[text], c.accent, `${text} on accent`);
      for (const s of ['background', 'card', 'muted']) {
        atLeast(4.5, c[text], c[s], `${text} on ${s}`);
        if (text !== 'link') atLeast(4.5, c[text], over(c[text], c[s], 0.15), `${text} on its tint on ${s}`);
      }
    }
    // Switches and bars are filled with `primary`.
    for (const s of ['background', 'card', 'muted']) atLeast(3, c.primary, c[s], `primary on ${s}`);
    for (const s of ['background', 'card', 'sidebar', 'sidebar-accent']) atLeast(3, c.ring, c[s], `ring on ${s}`);
  });

  it(`logo contrast (${id})`, () => {
    // DC-0022: the logo is drawn in the text colour and the link colour.
    for (const s of ['sidebar', 'background']) {
      atLeast(3, c.foreground, c[s], `foreground on ${s}`);
      atLeast(3, c.link, c[s], `link on ${s}`);
    }
  });

  it(`surface levels (${id})`, () => {
    expect(new Set([c.background, c.card, c.accent, c.sidebar]).size).toBe(4);
    atLeast(1.15, c.accent, c.card, 'hover on card');
    atLeast(1.15, c.accent, c.background, 'hover on page');
    atLeast(1.15, c.accent, c.sidebar, 'hover on sidebar');
    atLeast(1.15, c.accent, c.popover, 'hover on popup');
    atLeast(1.15, c.accent, c.muted, 'active tab on its list');
    // Rows hover with `accent/60`.
    for (const [s, min] of [['card', 1.15], ['background', 1.12], ['popover', 1.12]] as const) atLeast(min, over(c.accent, c[s], 0.6), c[s], `row hover on ${s}`);
    atLeast(1.15, c['sidebar-accent'], c.sidebar, 'sidebar hover on sidebar');
    if (base === 'dark') atLeast(1.25, c.card, c.background, 'card on page');
  });
});
