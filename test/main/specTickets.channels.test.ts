import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { COCKPIT_ROOT } from '../fixtures/workspace';

const SRC = path.join(COCKPIT_ROOT, 'src');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
}

describe('workflow actions are reachable only through the specTickets channels', () => {
  it('document writes are exposed only as renderer IPC channels', () => {
    const ipc = fs.readFileSync(path.join(SRC, 'main', 'ipc', 'specTickets.ipc.ts'), 'utf8');
    for (const channel of ['specTickets:saveDocument', 'specTickets:draftGate', 'specTickets:toggleTask']) {
      expect(ipc).toMatch(new RegExp(`ipcMain\\.handle\\(\\s*'${channel}'`));
    }
  });

  it('only specTickets.ipc imports SpecTicketsService', () => {
    const importers = sourceFiles(SRC)
      .filter((f) => !f.endsWith(`${path.sep}SpecTicketsService.ts`))
      .filter((f) => /from\s+['"][^'"]*SpecTicketsService['"]/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f).replace(/\\/g, '/'));
    expect(importers).toEqual(['main/ipc/specTickets.ipc.ts']);
  });

  // Events travel one way, from the main process to the page (DC-0016).
  it('the main process listens to no messages besides the handled channels', () => {
    const listeners = sourceFiles(path.join(SRC, 'main'))
      .filter((f) => /ipcMain\.(on|once|addListener)\(|\.on\(\s*['"](ipc-)?message['"]/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.basename(f));
    expect(listeners).toEqual([]);
  });
});
