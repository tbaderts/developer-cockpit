// Events go to the cockpit's own window as Electron messages; no port is opened (DC-0016).
import * as fs from 'fs';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CockpitEvent, EventType } from '../../src/shared/types/events';
import { windowBroadcast } from '../../src/main/windowBroadcast';
import { COCKPIT_ROOT } from '../fixtures/workspace';

const event = (type: EventType, payload: unknown = {}): CockpitEvent => ({ type, timestamp: 1, payload });

/** A window that copies what it is sent, as Electron does. */
function fakeWindow() {
  const received: [string, CockpitEvent][] = [];
  let destroyed = false;
  return {
    received,
    destroy: () => { destroyed = true; },
    isDestroyed: () => destroyed,
    webContents: { send: vi.fn((channel: string, e: CockpitEvent) => { received.push([channel, structuredClone(e)]); }) },
  };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
afterEach(() => { warn.mockRestore(); });

const EXAMPLES: CockpitEvent[] = [
  event('file:changed', { path: '/ws/a.md', kind: 'change' }),
  event('file:created', { path: '/ws/a.md', kind: 'add' }),
  event('file:deleted', { path: '/ws/a.md', kind: 'unlink' }),
  event('specs:tickets-changed', { path: '/ws/specs/changes/X-1' }),
  event('storyboards:changed', { reason: 'external' }),
  event('kb:changed', {}),
  event('ai:message', { runId: 'r', type: 'message', text: 'hello' }),
  event('ai:tool-call', { runId: 'r', type: 'tool-call', name: 'search', input: { q: ['a', 1, null] } }),
  event('ai:tool-result', { runId: 'r', type: 'tool-result', output: 'x' }),
  event('ai:done', { runId: 'r', type: 'done', usage: { inputTokens: 1 } }),
  event('ai:error', { runId: 'r', type: 'error', message: 'no' }),
];

describe('windowBroadcast', () => {
  it('sends each event type once, unchanged', () => {
    const win = fakeWindow();
    const { broadcast } = windowBroadcast(() => win as never);
    EXAMPLES.forEach(broadcast);
    expect(win.received).toEqual(EXAMPLES.map((e) => ['cockpit:event', e]));
  });

  it('covers every event type the main process sends', () => {
    const source = fs.readFileSync(path.join(COCKPIT_ROOT, 'src/shared/types/events.ts'), 'utf8');
    const types = [...source.slice(0, source.indexOf('export interface')).matchAll(/\| '([^']+)'/g)].map((m) => m[1]);
    expect(EXAMPLES.map((e) => e.type).sort()).toEqual(types.filter((t) => t !== 'connection:status').sort());
  });

  it('keeps the order', () => {
    const win = fakeWindow();
    const { broadcast } = windowBroadcast(() => win as never);
    for (let i = 0; i < 100; i++) broadcast(event('ai:message', i));
    expect(win.received.map(([, e]) => e.payload)).toEqual(Array.from({ length: 100 }, (_, i) => i));
  });

  it('sends only to its own window', () => {
    const [mine, other] = [fakeWindow(), fakeWindow()];
    windowBroadcast(() => mine as never).broadcast(EXAMPLES[0]);
    expect(mine.received).toHaveLength(1);
    expect(other.received).toHaveLength(0);
  });

  it('survives a missing, closed or reloading window', () => {
    let win: ReturnType<typeof fakeWindow> | null = null;
    const { broadcast } = windowBroadcast(() => win as never);
    broadcast(EXAMPLES[0]);
    win = fakeWindow();
    win.destroy();
    broadcast(EXAMPLES[0]);
    expect(win.webContents.send).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();

    win = fakeWindow();
    win.webContents.send.mockImplementationOnce(() => { throw new Error('Render frame was disposed'); });
    broadcast(EXAMPLES[0]);
    expect(warn.mock.calls).toEqual([['[events] could not send file:changed: Render frame was disposed']]);
    broadcast(EXAMPLES[1]);
    expect(win.received).toHaveLength(1);
  });
});

it('src/main opens no server', () => {
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const offenders = files(path.join(COCKPIT_ROOT, 'src', 'main'))
    .filter((f) => /from ['"]ws['"]|\bcreateServer\(|\.listen\(|WebSocket/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.basename(f));
  expect(offenders).toEqual([]);
});
