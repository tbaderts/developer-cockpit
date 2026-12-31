import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import viteConfig from '../../vite.config';
import { windowIconPath } from '../../src/main/windowIcon';

/** DC-0021: the main window shows the app icon, in a development run and in a packaged app. */

const REPO = path.resolve(__dirname, '..', '..');
/** Where tsc puts the main process, in both runs. */
const MAIN_DIR = path.join(REPO, 'dist', 'main');

describe('windowIconPath', () => {
  it('finds the icon in a development run', () => {
    const icon = windowIconPath(true, MAIN_DIR);
    expect(fs.existsSync(icon), icon).toBe(true);
  });

  it('finds the icon in a packaged app', () => {
    // Vite copies its public folder (public/ under its root) to its output folder as it is.
    const root = path.join(REPO, viteConfig.root!);
    const file = path.relative(path.resolve(root, viteConfig.build!.outDir!), windowIconPath(false, MAIN_DIR));
    expect(file).toBe('icon.png');
    expect(viteConfig.publicDir).toBeUndefined();
    expect(fs.existsSync(path.join(root, 'public', file))).toBe(true);
  });

  it('the main window gets the icon', () => {
    const index = fs.readFileSync(path.join(REPO, 'src', 'main', 'index.ts'), 'utf8');
    expect(index).toMatch(/new BrowserWindow\(\{[^}]*?\bicon: windowIconPath\(isDev, __dirname\),/);
  });
});
