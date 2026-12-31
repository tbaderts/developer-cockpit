import * as path from 'path';

/** The app icon: in a development run from the sources, otherwise from the build (Vite copies public/ there). */
export function windowIconPath(isDev: boolean, mainDir: string): string {
  return isDev
    ? path.join(mainDir, '../../src/renderer/public/icon.png')
    : path.join(mainDir, '../renderer/icon.png');
}
