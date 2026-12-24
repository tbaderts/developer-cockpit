import * as fs from 'fs';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as path from 'path';
import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// DC-0014: links open in the browser and the window never leaves the cockpit's page. The browser is
// replaced by a list, and the "web" by a server on this machine, so nothing leaves the test.

let web: http.Server;
let base: string;
const visits: string[] = [];

test.beforeAll(async () => {
  web = http.createServer((req, res) => { visits.push(req.url ?? ''); res.setHeader('content-type', 'text/html'); res.end('<h1>foreign page</h1>'); });
  await new Promise<void>((resolve) => web.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
});
test.afterAll(() => { web.close(); });
test.beforeEach(() => { visits.length = 0; });

function seed(workspace: string): void {
  fs.mkdirSync(path.join(workspace, 'knowledge-base', 'guide'));
  fs.writeFileSync(path.join(workspace, 'knowledge-base', 'guide', 'links.md'), [
    '---', 'title: Link Page', 'type: concept', '---', '# Link Page', '',
    `[web link](${base}/markdown) and [relative link](../other.md) and [section link](#below) and [mail link](mailto:a@example.test)`, '',
    '```mermaid', 'flowchart LR', '  A[Linked node] --> B[Other]', `  click A "${base}/diagram"`, '```', '', '## Below', '',
  ].join('\n'));
}

/** A real mouse click. `locator.click()` would wait for the navigation that the cockpit cancels. */
async function mouseClick(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function openLinkPage(app: ElectronApplication, page: Page) {
  await app.evaluate(({ shell }) => {
    const opened: string[] = [];
    (globalThis as unknown as { opened: string[] }).opened = opened;
    shell.openExternal = async (url: string) => { opened.push(url); };
  });
  await page.getByRole('button', { name: 'Knowledge Base', exact: true }).click();
  await page.getByRole('button', { name: /guide/ }).first().click();
  await page.getByRole('button', { name: /Link Page/ }).first().click();
  await expect(page.getByRole('link', { name: 'web link' })).toBeVisible();
  const own = page.url();
  return {
    opened: () => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened),
    /** Leaves time for a navigation or a window that must not happen, then checks both. */
    stays: async () => {
      await page.waitForTimeout(500);
      expect(page.url().split('#')[0]).toBe(own.split('#')[0]);
      expect(app.windows()).toHaveLength(1);
      expect(visits).toEqual([]);
      expect(await page.evaluate(() => typeof (window as unknown as { cockpit?: unknown }).cockpit)).toBe('object');
    },
  };
}

test('a Markdown link opens the browser once', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const w = await openLinkPage(app, page);
  await page.getByRole('link', { name: 'web link' }).click();
  await w.stays();
  expect(await w.opened()).toEqual([`${base}/markdown`]);
});

// Playwright's locators wait for a navigation that the cockpit cancelled, so each click on a link comes last.

test('a diagram link opens the browser once', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const w = await openLinkPage(app, page);
  const node = page.getByTestId('mermaid-diagram').getByText('Linked node');
  await expect(node).toBeVisible();
  await mouseClick(page, node);
  await w.stays();
  expect(await w.opened()).toEqual([`${base}/diagram`]);
});

test('a link in the enlarged diagram opens the browser once, and a drag on it pans', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const w = await openLinkPage(app, page);
  await page.getByRole('button', { name: 'Expand diagram' }).click();
  const node = page.getByTestId('mermaid-zoom-viewport').getByText('Linked node');
  await expect(node).toBeVisible();
  await page.waitForTimeout(400); // the dialog's opening animation

  const before = (await node.boundingBox())!;
  await page.mouse.move(before.x + 5, before.y + 5);
  await page.mouse.down();
  await page.mouse.move(before.x + 65, before.y + 45, { steps: 6 });
  await page.mouse.up();
  await w.stays();
  const after = (await node.boundingBox())!;
  expect(Math.round(after.x - before.x)).toBe(60);
  expect(await w.opened()).toEqual([]);

  await mouseClick(page, node);
  await w.stays();
  expect(await w.opened()).toEqual([`${base}/diagram`]);
});

test('relative, section and mail links open nothing', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const w = await openLinkPage(app, page);
  for (const name of ['relative link', 'section link', 'mail link']) {
    await mouseClick(page, page.getByRole('link', { name }));
    await w.stays();
  }
  expect(await w.opened()).toEqual([]);
});

test('a script cannot leave the page', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const w = await openLinkPage(app, page);
  await page.evaluate((file) => { location.href = file; }, `file://${workspace}/knowledge-base/guide/links.md`);
  await w.stays();
  await page.evaluate((url) => { location.href = url; }, `${base}/script`);
  await w.stays();
});

test('reload keeps the API, and a foreign page gets no answer', async ({ workspace, launch }) => {
  seed(workspace);
  const { app, page } = await launch();
  const ask = () => page.evaluate(async () => {
    const api = (window as unknown as { cockpit: { shell: { getAppVersion(): Promise<string> } } }).cockpit;
    return api.shell.getAppVersion().then((v) => `answer ${typeof v}`, (e: Error) => `error ${e.message}`);
  });
  expect(await ask()).toBe('answer string');
  await page.evaluate(() => location.reload());
  await page.waitForLoadState('load');
  await expect(page.getByRole('button', { name: 'Knowledge Base', exact: true })).toBeVisible();
  expect(await ask()).toBe('answer string');

  // Only the main process can still load another page; even then the API stays closed.
  await app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows()[0].loadURL(url), `${base}/foreign`);
  await expect(page.getByText('foreign page')).toBeVisible();
  expect(await ask()).toMatch(/^error .*shell:getAppVersion refused/);
});
