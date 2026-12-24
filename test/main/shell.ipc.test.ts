// shell:openExternal passes only http(s) addresses to the operating system (DC-0014).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';

const openExternal = vi.hoisted(() => vi.fn(async (_url: string) => undefined));
vi.mock('electron', () => ({ shell: { openExternal, showItemInFolder: vi.fn() }, app: { getVersion: () => '1' }, Menu: {}, BrowserWindow: {} }));
import { registerShellIpc } from '../../src/main/ipc/shell.ipc';
import { helpLinkItems } from '../../src/main/menu';

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
registerShellIpc({ handle: (c: string, fn: (...args: unknown[]) => Promise<unknown>) => handlers.set(c, fn) } as unknown as IpcMain);
const call = (url: unknown) => handlers.get('shell:openExternal')!({}, url);

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { openExternal.mockClear(); warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
afterEach(() => { warn.mockRestore(); });

describe('shell:openExternal', () => {
  it.each(['file:///etc/passwd', 'javascript:alert(1)', 'mailto:a@example.test', 'ms-settings:privacy', 'not an address', undefined])('refuses %s', async (url) => {
    await expect(call(url)).resolves.toBeUndefined();
    expect(openExternal).not.toHaveBeenCalled();
    expect(warn.mock.calls[0][0]).toMatch(/^\[shell\] refused/);
  });

  it('opens http and https', async () => {
    await call('http://localhost:3000/d/a?b=c#d');
    await call('https://example.test/');
    expect(openExternal.mock.calls).toEqual([['http://localhost:3000/d/a?b=c#d'], ['https://example.test/']]);
  });

  it('resolves when the operating system cannot open the address', async () => {
    openExternal.mockRejectedValueOnce(new Error('no browser'));
    await expect(call('https://example.test/')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

it('a Help menu link opens in the browser', () => {
  const [, item] = helpLinkItems([{ label: 'Docs', url: 'https://docs.example.test' }]);
  (item.click as () => void)();
  expect(openExternal.mock.calls).toEqual([['https://docs.example.test/']]);
});
