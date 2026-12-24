import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import type { ElectronApplication, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// DC-0016: events are Electron messages to the cockpit's own window. No port is opened, several
// cockpits run side by side, and events survive a reload.

type Received = { type: string; payload: { path?: string } & number };

const connected = (page: Page) => expect(page.getByText('Connected', { exact: true })).toBeVisible({ timeout: 10_000 });

/** Records every event the page gets from now on. */
const record = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { got: unknown[]; cockpit: { events: { subscribe(l: (e: unknown) => void): void } } };
  w.got = [];
  w.cockpit.events.subscribe((e) => w.got.push(e));
});
const received = (page: Page) => page.evaluate(() => (window as unknown as { got: unknown[] }).got) as Promise<Received[]>;

/** Creates a knowledge-base file and waits until the page heard of it (the watcher starts 1.5 s after the window). */
async function touch(workspace: string, page: Page, name: string): Promise<Received[]> {
  const file = path.join(workspace, 'knowledge-base', name);
  await expect(async () => {
    fs.writeFileSync(file, `# ${Date.now()}\n`);
    await page.waitForTimeout(700);
    expect((await received(page)).some((e) => e.payload.path === file)).toBe(true);
  }).toPass({ timeout: 20_000 });
  return received(page);
}

function output(app: ElectronApplication): () => string {
  let text = '';
  app.process().stdout?.on('data', (d) => { text += d; });
  app.process().stderr?.on('data', (d) => { text += d; });
  return () => text;
}

const canConnect = (port: number) => new Promise<boolean>((resolve) => {
  const socket = net.connect(port, '127.0.0.1');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

async function listening(): Promise<{ port: number; close: () => void }> {
  const server = net.createServer((s) => s.destroy());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { port: (server.address() as net.AddressInfo).port, close: () => server.close() };
}

test('nothing listens on COCKPIT_WS_PORT', async ({ launch }) => {
  const { port, close } = await listening();
  close();
  const { page } = await launch({ COCKPIT_WS_PORT: String(port) });
  await connected(page);
  expect(await canConnect(port)).toBe(false);
});

test('starts with COCKPIT_WS_PORT set to a port in use, and receives events', async ({ workspace, launch }) => {
  const { port, close } = await listening();
  try {
    const { page } = await launch({ COCKPIT_WS_PORT: String(port) });
    await connected(page);
    await record(page);
    await touch(workspace, page, 'a.md');
  } finally {
    close();
  }
});

test('a second cockpit starts next to the first, and a file change reaches only its own cockpit', async ({ workspace, launch }) => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-e2e-second-'));
  fs.mkdirSync(path.join(other, 'knowledge-base'));
  try {
    const first = await launch();
    const firstOutput = output(first.app);
    await connected(first.page);
    // Electron keeps one browser profile per user-data folder; the settings folder is shared, as for a real user.
    const second = await launch({ COCKPIT_WORKSPACE_ROOT: other });
    const secondOutput = output(second.app);
    await connected(second.page);
    await connected(first.page);

    await record(first.page);
    await record(second.page);
    await touch(workspace, first.page, 'first.md');
    await touch(other, second.page, 'second.md');
    expect((await received(first.page)).filter((e) => e.payload.path?.startsWith(other))).toEqual([]);
    expect((await received(second.page)).filter((e) => e.payload.path?.startsWith(workspace))).toEqual([]);
    expect(firstOutput() + secondOutput()).not.toMatch(/EADDRINUSE|Unhandled|Uncaught/);
  } finally {
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test('events arrive once and in order, also after a reload', async ({ launch }) => {
  const { app, page } = await launch();
  await connected(page);
  for (const round of ['start', 'after a reload']) {
    await record(page);
    await app.evaluate(({ BrowserWindow }) => {
      const { webContents } = BrowserWindow.getAllWindows()[0];
      for (let i = 0; i < 200; i++) webContents.send('cockpit:event', { type: 'ai:message', timestamp: 1, payload: i });
    });
    await page.waitForTimeout(300);
    const got = (await received(page)).filter((e) => e.type === 'ai:message').map((e) => e.payload);
    expect(got, round).toEqual(Array.from({ length: 200 }, (_, i) => i));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload());
    await page.waitForTimeout(1000);
    await connected(page);
  }
});
