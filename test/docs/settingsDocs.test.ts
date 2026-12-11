import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/** DC-0009: the settings documents describe only settings that do something. */

const SPEC = path.resolve(__dirname, '..', '..', 'spec');
const read = (name: string) => fs.readFileSync(path.join(SPEC, name), 'utf8');
const REMOVED = [
  'autoFetch', 'fetchIntervalSeconds', 'fileExtensions', 'excludePatterns', 'autoGenerate',
  'auto fetch', 'fetch interval', 'file extensions', 'exclude patterns', 'auto-generate', 'auto generate',
];

describe('settings documents (DC-0009)', () => {
  it('the settings documents match the config shape (DC-0009)', () => {
    for (const name of ['03-views.md', '04-data-model.md']) {
      const text = read(name).toLowerCase();
      for (const term of REMOVED) expect(text, `${name}: ${term}`).not.toContain(term.toLowerCase());
      expect(text, name).not.toContain('no effect yet');
      expect(text, name).not.toContain('nothing reads them yet');
    }
    expect(read('03-views.md')).toMatch(/font size of the editors/i);
  });
});
