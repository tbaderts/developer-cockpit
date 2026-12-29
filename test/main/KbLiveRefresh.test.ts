// Changes under a knowledge base root on disk rescan it and tell the page, without a restart.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { kbLiveRefresh } from '../../src/main/services/KbLiveRefresh';
import { KbService } from '../../src/main/services/KbService';
import { WatcherService } from '../../src/main/services/WatcherService';
import type { CockpitEvent } from '../../src/shared/types/events';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const doc = (title: string) => `---\ntitle: ${title}\n---\n# ${title}\n`;

describe('kbLiveRefresh', () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => cleanups.splice(0).reverse().forEach((c) => c()));

  function setup() {
    const root = path.resolve('/ws/kb');
    const rescan = vi.fn(async () => {});
    const broadcast = vi.fn();
    const onPath = kbLiveRefresh({ roots: () => [root], rescan, events: { broadcast }, debounceMs: 10 });
    return { root, rescan, broadcast, onPath };
  }

  it('turns a burst into one rescan, then one kb:changed', async () => {
    const { root, rescan, broadcast, onPath } = setup();
    for (let i = 0; i < 20; i++) onPath(path.join(root, `d${i}.md`), 'change');
    onPath(path.join(root, 'old'), 'unlinkDir');
    await sleep(60);
    expect(rescan).toHaveBeenCalledTimes(1);
    expect(broadcast).toHaveBeenCalledTimes(1);
    expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'kb:changed' }));
  });

  it('ignores files outside the roots and files that are not Markdown', async () => {
    const { root, rescan, broadcast, onPath } = setup();
    onPath(`${root}-other${path.sep}a.md`, 'change');
    onPath(path.join(root, 'image.svg'), 'add');
    await sleep(60);
    expect(rescan).not.toHaveBeenCalled();
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('shows edited, new and deleted documents of a watched knowledge base', async () => {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-live-'));
    cleanups.push(() => fs.rmSync(ws, { recursive: true, force: true }));
    const kbPath = path.join(ws, 'kb');
    fs.mkdirSync(kbPath);
    fs.writeFileSync(path.join(kbPath, 'a.md'), doc('Before'));
    fs.writeFileSync(path.join(kbPath, 'gone.md'), doc('Gone'));
    const kb = new KbService(kbPath);
    await kb.scan();
    const events: CockpitEvent[] = [];
    const sink = { broadcast: (e: CockpitEvent) => void events.push(e) };
    const watcher = new WatcherService(ws, sink, ['kb']);
    cleanups.push(() => watcher.stop());
    watcher.onPath(kbLiveRefresh({ roots: () => [kbPath], rescan: () => kb.scan(), events: sink }));
    watcher.start();
    await sleep(1000); // let chokidar finish its initial scan

    fs.writeFileSync(path.join(kbPath, 'a.md'), doc('After'));
    fs.mkdirSync(path.join(kbPath, 'new'));
    fs.writeFileSync(path.join(kbPath, 'new', 'b.md'), doc('New'));
    fs.rmSync(path.join(kbPath, 'gone.md'));

    await vi.waitFor(() => {
      expect(events.some((e) => e.type === 'kb:changed')).toBe(true);
      expect(kb.getDocument('a.md')?.title).toBe('After');
      expect(kb.getDocument('new/b.md')?.title).toBe('New');
      expect(kb.getDocument('gone.md')).toBeUndefined();
    }, { timeout: 4000, interval: 50 });
  });

  it('overlapping scans do not list a document twice', async () => {
    const kbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-overlap-'));
    cleanups.push(() => fs.rmSync(kbPath, { recursive: true, force: true }));
    fs.mkdirSync(path.join(kbPath, 'x'));
    fs.writeFileSync(path.join(kbPath, 'x', 'a.md'), doc('A'));
    fs.writeFileSync(path.join(kbPath, 'z.md'), doc('Z'));
    const kb = new KbService(kbPath);
    await Promise.all([kb.scan(), kb.scan()]);
    expect(kb.getDocuments('x')).toHaveLength(1);
    expect(kb.getDocuments('root')).toHaveLength(1);
  });
});
