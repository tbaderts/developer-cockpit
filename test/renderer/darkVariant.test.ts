import * as path from 'path';
import { compile } from '@tailwindcss/node';
import { expect, it } from 'vitest';
import { CSS, CSS_FILE } from './themeCss';

/** DC-0019 AC-6: `dark:` styles depend on the cockpit's theme class, not on the desktop. */
it("dark: follows the cockpit's theme", async () => {
  const compiler = await compile(CSS, { base: path.dirname(CSS_FILE), onDependency: () => {} });
  const css = compiler.build(['dark:bg-card']);
  expect(css).toMatch(/\.dark\\:bg-card\s*\{\s*&:where\(\.dark, \.dark \*\)/);
  expect(css).not.toContain('prefers-color-scheme');
});

/** An unlayered rule beats every utility: with one, no `border-<colour>` class had an effect. */
it('border colour classes win over the default border colour', async () => {
  const compiler = await compile(CSS, { base: path.dirname(CSS_FILE), onDependency: () => {} });
  const css = compiler.build(['border-warning']);
  expect(css).toMatch(/@layer base \{\s*\* \{\s*border-color: var\(--color-border\);/);
  expect(css).not.toMatch(/^\* \{/m);
});
