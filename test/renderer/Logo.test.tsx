// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Logo, LogoMark } from '../../src/renderer/components/Logo';

afterEach(cleanup);

/** DC-0022 */
describe('Logo', () => {
  it('takes its colours from the theme', () => {
    const { container } = render(<><Logo /><LogoMark /></>);
    const paths = [...container.querySelectorAll('path')];
    // The white arc, the accent arc, the chevron and the cursor; the logo then has its two words.
    const gauge = ['stroke-foreground', 'stroke-link', 'stroke-foreground', 'stroke-link'];
    expect(paths.map((p) => p.getAttribute('class'))).toEqual([...gauge, 'fill-foreground', 'fill-link', ...gauge]);
    for (const p of paths) {
      expect(p.getAttribute('stroke')).toBeNull();
      expect(p.getAttribute('fill')).toBe(p.getAttribute('class')!.startsWith('stroke') ? 'none' : null);
    }
  });

  it('the logo has the name, the mark leaves it to its button', () => {
    const { container } = render(<><Logo /><LogoMark /></>);
    expect(screen.getAllByRole('img').map((e) => e.getAttribute('aria-label'))).toEqual(['Developer Cockpit']);
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
  });
});
