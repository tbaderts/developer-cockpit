import React from 'react';
import type { ThemeId } from '@shared/types/config';

/** Page, card and accent colour of a theme. `data-theme` gives the element that theme's colours (DC-0019). */
export function ThemeSwatch({ theme }: { theme: ThemeId }) {
  return (
    <span aria-hidden="true" data-testid="theme-swatch" data-theme={theme} className="inline-flex h-4 w-12 shrink-0 overflow-hidden rounded border border-input">
      <span className="flex-1 bg-background" />
      <span className="flex-1 bg-card" />
      <span className="flex-1 bg-primary" />
    </span>
  );
}
