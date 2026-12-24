import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import type { FSWatcher as ChokidarWatcher } from 'chokidar';
import { WatcherService } from '../../src/main/services/WatcherService';
import type { WebSocketServer } from '../../src/main/websocket/server';
import type { CockpitEvent } from '../../src/shared/types/events';
import { createWorkspace, ticketMeta, type Workspace } from '../fixtures/workspace';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `fs.watch` as on Windows and macOS: records what is opened, and lets the test send events. */
function fakeNative(platform: 'win32' | 'darwin') {
  const opened: { dir: string; recursive: boolean; closed: boolean; send: (event: string, file: string | null) => void; handle: EventEmitter }[] = [];
  const watch = (dir: string, options: { recursive: boolean }, listener: (event: string, file: string | null) => void) => {
    const entry = { dir, recursive: options.recursive, closed: false, send: listener, handle: new EventEmitter() };
    opened.push(entry);
    return Object.assign(entry.handle, { close: () => { entry.closed = true; } }) as unknown as fs.FSWatcher;
  };
  return { deps: { platform, watch }, opened, open: () => opened.filter((o) => !o.closed) };
}

describe('WatcherService: ticket folders (DC-0013)', () => {
  let ws: Workspace;
  let watcher: WatcherService | null = null;
  let events: CockpitEvent[];
  const ticketEvents = () => events.filter((e) => e.type === 'specs:tickets-changed');
  const spec = (...p: string[]) => path.join(ws.root, 'specs', ...p);

  function start(projectPaths: string[] = [], deps?: ReturnType<typeof fakeNative>['deps']): WatcherService {
    const broadcaster = { broadcast: (e: CockpitEvent) => events.push(e) } as unknown as WebSocketServer;
    watcher = new WatcherService(ws.root, broadcaster, projectPaths, deps);
    watcher.start();
    return watcher;
  }
  /** Runs `change` and expects a ticket event for it within 2 s. */
  async function reports(change: () => void): Promise<void> {
    events.length = 0;
    change();
    await vi.waitFor(() => expect(ticketEvents().length).toBeGreaterThan(0), { timeout: 2000, interval: 25 });
  }

  beforeEach(() => {
    ws = createWorkspace();
    events = [];
  });
  afterEach(() => {
    watcher?.stop();
    watcher = null;
    ws.cleanup();
  });

  // AC-1: fails on Windows (EPERM) when any folder inside the ticket has a watch handle.
  it('a ticket folder with evidence can be renamed while watched', async () => {
    const dir = ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
    fs.mkdirSync(path.join(dir, 'evidence'));
    fs.writeFileSync(path.join(dir, 'evidence', 'last-run.json'), '{}');
    start(['specs']);
    await sleep(1000);
    fs.renameSync(dir, spec('archive', 'SPEC-0001-a'));
    expect(fs.existsSync(spec('archive', 'SPEC-0001-a', 'evidence', 'last-run.json'))).toBe(true);
  });

  // AC-2
  it('spec archive and spec withdraw succeed while watched', async () => {
    for (const [n, status] of [[1, 'done'], [2, 'design']] as const) {
      const dir = ws.writeTicket(`changes/SPEC-000${n}-a`, ticketMeta(`SPEC-000${n}`, { status }));
      fs.mkdirSync(path.join(dir, 'evidence'));
    }
    start();
    await sleep(1000);
    expect(ws.cli('archive', 'SPEC-0001')).toMatchObject({ status: 0 });
    expect(ws.cli('withdraw', 'SPEC-0002', 'not needed')).toMatchObject({ status: 0 });
    expect(fs.readdirSync(spec('archive')).filter((f) => f.startsWith('SPEC'))).toEqual(['SPEC-0001-a', 'SPEC-0002-a']);
  });

  // AC-3
  it.each(['win32', 'darwin'] as const)('holds no handle below the ticket folders (%s)', async (platform) => {
    const dir = ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
    fs.mkdirSync(path.join(dir, 'evidence'));
    const native = fakeNative(platform);
    const w = start(['specs', '.', 'specs/changes'], native.deps);
    w.setExtraPaths([dir]);
    await sleep(1000);

    expect(native.open().map(({ dir: d, recursive }) => ({ dir: d, recursive }))).toEqual([{ dir: spec(), recursive: true }]);
    const chokidar = (w as unknown as { watcher: ChokidarWatcher }).watcher;
    const watched = Object.entries(chokidar.getWatched()).flatMap(([d, names]) => [d, ...names.map((n) => path.join(d, n))]);
    expect(watched).toContain(spec('tools')); // the project's own paths are watched
    expect(watched.filter((p) => /specs[\\/](changes|archive)/.test(p))).toEqual([]);
  });

  // AC-4
  it('reports create, change, delete and archive once per burst', async () => {
    start(['specs']);
    await sleep(1000);
    const file = spec('changes', 'SPEC-0001-a', 'ticket.md');
    const steps = [
      () => ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001')),
      () => fs.appendFileSync(file, '- a line\n'),
      () => fs.renameSync(spec('changes', 'SPEC-0001-a'), spec('archive', 'SPEC-0001-a')),
      () => fs.rmSync(spec('archive', 'SPEC-0001-a', 'ticket.md')),
    ];
    for (const step of steps) {
      await reports(step);
      await sleep(700);
      expect(ticketEvents(), step.toString()).toHaveLength(1);
    }
  });

  // AC-4: what Windows and macOS report, mapped to the cockpit's events
  it('maps native events', async () => {
    ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
    const native = fakeNative('win32');
    const seen: string[] = [];
    start([], native.deps).onPath((p, kind) => seen.push(`${kind} ${path.relative(spec(), p).replace(/\\/g, '/')}`));
    const send = native.opened[0].send;
    send('change', path.join('changes', 'SPEC-0001-a', 'ticket.md'));
    send('rename', path.join('changes', 'SPEC-0001-a', 'ticket.md'));
    send('rename', path.join('changes', 'SPEC-0001-a'));
    send('change', path.join('changes', 'SPEC-0001-a')); // a folder's own time stamp: nothing new
    send('rename', path.join('changes', 'SPEC-0002-gone'));
    send('change', path.join('tools', 'spec.mjs')); // not a ticket
    send('change', null); // overflow
    expect(seen).toEqual([
      'change changes/SPEC-0001-a/ticket.md', 'add changes/SPEC-0001-a/ticket.md', 'addDir changes/SPEC-0001-a',
      'unlink changes/SPEC-0002-gone', 'change changes',
    ]);
    await vi.waitFor(() => expect(ticketEvents()).toHaveLength(1), { timeout: 2000 });
  });

  // AC-5
  it('starts without specs and picks it up later', async () => {
    fs.rmSync(spec(), { recursive: true });
    start();
    await sleep(500);
    await reports(() => ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001')));
    await sleep(1000);
    await reports(() => fs.appendFileSync(spec('changes', 'SPEC-0001-a', 'ticket.md'), '- a line\n'));
  });

  it('picks up a new archive folder', async () => {
    fs.rmSync(spec('archive'), { recursive: true });
    ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
    start();
    await sleep(1000);
    await reports(() => {
      fs.mkdirSync(spec('archive'));
      fs.renameSync(spec('changes', 'SPEC-0001-a'), spec('archive', 'SPEC-0001-a'));
    });
    await sleep(1000);
    await reports(() => fs.appendFileSync(spec('archive', 'SPEC-0001-a', 'ticket.md'), '- a line\n'));
  });

  it('opens again after the watched folder fails', async () => {
    const native = fakeNative('win32');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    start([], native.deps);
    native.opened[0].handle.emit('error', new Error('EPERM'));
    expect(native.open()).toHaveLength(0);
    await vi.waitFor(() => expect(native.open()).toHaveLength(1), { timeout: 2000 });
    await vi.waitFor(() => expect(ticketEvents()).toHaveLength(1), { timeout: 1000 });
  });

  it('opens again within 2 s each time specs is removed and comes back', async () => {
    ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
    start();
    await sleep(1000);
    for (let round = 1; round <= 3; round++) {
      fs.rmSync(spec(), { recursive: true });
      await sleep(400); // chokidar reports the removal
      events.length = 0;
      ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
      await vi.waitFor(() => expect(ticketEvents().length, `round ${round}`).toBeGreaterThan(0), { timeout: 2000, interval: 25 });
      await sleep(500);
      await reports(() => fs.appendFileSync(spec('changes', 'SPEC-0001-a', 'ticket.md'), '- a line\n'));
    }
  });

  // Newer Node versions report a deleted watched folder as a `rename` of itself, not as an error.
  it('notices that specs was deleted from a native rename event', async () => {
    const native = fakeNative('win32');
    start([], native.deps);
    fs.rmSync(spec(), { recursive: true });
    native.opened[0].send('rename', spec());
    expect(native.opened[0].closed).toBe(true);
    await vi.waitFor(() => expect(native.open().map((o) => o.dir)).toEqual([ws.root]), { timeout: 2000 });
  });

  it('reports nothing while it cannot open the folder', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const watch = vi.fn(() => { throw new Error('ENOSPC'); });
    start([], { platform: 'win32', watch });
    await vi.waitFor(() => expect(watch).toHaveBeenCalledTimes(2), { timeout: 2000 });
    await sleep(500);
    expect(ticketEvents()).toEqual([]);
  });

  // AC-6
  it('stop and retarget silence the old workspace', async () => {
    const other = createWorkspace();
    try {
      const w = start();
      await sleep(1000);
      w.retarget(other.root, []);
      await sleep(1000);
      events.length = 0;
      ws.writeTicket('changes/SPEC-0001-a', ticketMeta('SPEC-0001'));
      await sleep(1000);
      expect(events).toEqual([]);
      await reports(() => other.writeTicket('changes/SPEC-0002-b', ticketMeta('SPEC-0002')));

      w.stop();
      await sleep(500);
      events.length = 0;
      other.writeTicket('changes/SPEC-0003-c', ticketMeta('SPEC-0003'));
      await sleep(1000);
      expect(events).toEqual([]);
    } finally {
      watcher?.stop();
      other.cleanup();
    }
  });
});
