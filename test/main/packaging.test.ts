import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'yaml';
import { UUID } from 'builder-util-runtime';

/** DC-0006: the app id is project-neutral, and installers still upgrade existing installs. */

const REPO = path.resolve(__dirname, '..', '..');
const builder = parse(fs.readFileSync(path.join(REPO, 'electron-builder.yml'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));

const APP_ID = 'io.github.tbaderts.developer-cockpit';
const PREVIOUS_APP_ID = 'com.oms.developer-cockpit';
/** electron-builder's namespace for installer GUIDs (app-builder-lib NsisTarget: ELECTRON_BUILDER_NS_UUID). */
const NS = UUID.parse('50e065bc-3134-11e6-9bab-38c9862bdaf3');
const guidOf = (appId: string) => UUID.v5(appId, NS);

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return full.includes(path.join('renderer', 'public')) ? [] : sources(full);
    return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
  });
}

/** Width and height of the largest image in a PNG or ICO file. */
function largestImage(file: string): [number, number] {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  // ICO: the image count at 4, then 16 bytes per image; a size of 0 means 256.
  const sizes = Array.from({ length: b.readUInt16LE(4) }, (_, i): [number, number] => [b[6 + i * 16] || 256, b[7 + i * 16] || 256]);
  return sizes.sort((x, y) => y[0] - x[0])[0];
}

describe('packaging icon (DC-0021)', () => {
  it('the configured icons exist and are large enough', () => {
    const icons = [builder.icon, builder.win?.icon, builder.mac?.icon, builder.linux?.icon].filter(Boolean) as string[];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      const file = path.join(REPO, icon);
      expect(fs.existsSync(file), icon).toBe(true);
      const [width, height] = largestImage(file);
      const min = icon.endsWith('.ico') ? 256 : 512;
      expect(Math.min(width, height), icon).toBeGreaterThanOrEqual(min);
    }
  });
});

describe('packaging identity', () => {
  it('the app id is project-neutral', () => {
    expect(builder.appId).toBe(APP_ID);
  });

  it("the installer GUID is pinned to the previous app id's GUID", () => {
    expect(guidOf(PREVIOUS_APP_ID)).toBe('e8cfb4a6-b970-5d3f-a3d7-f30e6a392a1a');
    expect(builder.nsis?.guid).toBe(guidOf(PREVIOUS_APP_ID));
    expect(builder.nsis?.guid).not.toBe(guidOf(builder.appId));
  });

  it('settings locations do not depend on the app id', () => {
    expect(builder.productName).toBe('Developer Cockpit');
    expect(pkg.name).toBe('developer-cockpit');
    const readers = sources(path.join(REPO, 'src')).filter((f) => {
      const text = fs.readFileSync(f, 'utf8');
      return /\bappId\b|setAppUserModelId/.test(text) || text.includes(APP_ID) || text.includes(PREVIOUS_APP_ID);
    });
    expect(readers).toEqual([]);
  });
});
