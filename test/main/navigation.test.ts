// The main window never leaves the cockpit's page, and only http(s) links reach the browser (DC-0014).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardWindow, isOwnPage, openExternalSafely } from '../../src/main/security/navigation';

const PACKAGED = 'file:///opt/dev%20cockpit/%231/dist/renderer/index.html';
const DEV = 'http://localhost:5180/';
const LINK = 'https://docs.example.test/page?token=s3cret';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
afterEach(() => { warn.mockRestore(); });

type Listener = (event: { url: string; isMainFrame: boolean; preventDefault: () => void }) => void;

function guarded(pageUrl: string) {
  const listeners = new Map<string, Listener>();
  let windowOpen: (details: { url: string }) => { action: string } = () => ({ action: 'allow' });
  const open = vi.fn(async (_url: string) => undefined);
  guardWindow({
    on: (name: string, fn: Listener) => listeners.set(name, fn),
    setWindowOpenHandler: (fn: typeof windowOpen) => { windowOpen = fn; },
  } as never, pageUrl, open);
  const fire = (name: string, url: string, isMainFrame = true) => {
    const preventDefault = vi.fn();
    const listener = listeners.get(name);
    if (!listener) throw new Error(`no listener for ${name}`);
    listener({ url, isMainFrame, preventDefault });
    return { blocked: preventDefault.mock.calls.length > 0 };
  };
  return { open, navigate: (url: string, main = true) => fire('will-frame-navigate', url, main), redirect: (url: string) => fire('will-redirect', url), newWindow: (url: string) => windowOpen({ url }) };
}

describe('isOwnPage', () => {
  it('compares the file address without section and query, also on Windows', () => {
    const win = 'file:///C:/Program%20Files/Cockpit%20%231/index.html';
    expect(isOwnPage(`${win}#a`, win)).toBe(true);
    expect(isOwnPage(`${win}?x=1`, win)).toBe(true);
    expect(isOwnPage('file:///C:/Program%20Files/other.html', win)).toBe(false);
    expect(isOwnPage('file://server/C:/Program%20Files/Cockpit%20%231/index.html', win)).toBe(false);
  });

  it('ignores the case of a Windows drive letter, which Chromium changes', () => {
    expect(isOwnPage('file:///C:/a/index.html', 'file:///c:/a/index.html')).toBe(true);
    expect(isOwnPage('file:///c:/a/index.html', 'file:///C:/a/index.html')).toBe(true);
    expect(isOwnPage('file:///D:/a/index.html', 'file:///c:/a/index.html')).toBe(false);
  });

  it('compares origin and path on the development server', () => {
    expect(isOwnPage('http://localhost:5180/?t=1#x', DEV)).toBe(true);
    for (const url of ['http://localhost:5180/x', 'blob:http://localhost:5180/1b2c', 'http://localhost:5181/', 'https://localhost:5180/', 'http://localhost:5180.example.test/', 'about:blank', '', 'nonsense']) {
      expect(isOwnPage(url, DEV), url).toBe(false);
    }
  });
});

describe('guardWindow', () => {
  it.each([PACKAGED, DEV])('a link in the page opens the browser once (%s)', (page) => {
    const w = guarded(page);
    expect(w.navigate(LINK).blocked).toBe(true);
    expect(w.open.mock.calls).toEqual([[LINK]]);
  });

  it.each([PACKAGED, DEV])('a new window is denied and opens the browser once (%s)', (page) => {
    const w = guarded(page);
    expect(w.newWindow(LINK)).toEqual({ action: 'deny' });
    expect(w.open.mock.calls).toEqual([[LINK]]);
  });

  it('blocks scripts, redirects, frames and dropped files', () => {
    const w = guarded(PACKAGED);
    expect(w.navigate('file:///home/me/dropped.html').blocked).toBe(true);
    expect(w.redirect(LINK).blocked).toBe(true);
    expect(w.navigate(LINK, false).blocked).toBe(true);
    expect(w.navigate(PACKAGED, false).blocked).toBe(true);
    expect(w.open).not.toHaveBeenCalled();
    expect(w.navigate('http://example.test/').blocked).toBe(true);
  });

  it.each([
    [PACKAGED, 'file:///opt/dev%20cockpit/%231/dist/other.md', `${PACKAGED}#section`],
    [DEV, 'http://localhost:5180/other.md', `${DEV}#section`],
  ])('a relative or section link opens nothing (%s)', (page, relative, section) => {
    const w = guarded(page);
    expect(w.newWindow(relative)).toEqual({ action: 'deny' });
    expect(w.newWindow(section)).toEqual({ action: 'deny' });
    // A diagram link has no target, so it navigates instead of asking for a window.
    expect(w.navigate(relative).blocked).toBe(true);
    expect(w.open).not.toHaveBeenCalled();
  });

  it.each([PACKAGED, DEV])('refuses a clicked link of another scheme with a warning (%s)', (page) => {
    const w = guarded(page);
    const bad = ['file:///etc/passwd', 'javascript:alert(1)', 'mailto:a@example.test', 'ms-settings:privacy', 'nonsense'];
    for (const url of bad) {
      expect(w.newWindow(url), url).toEqual({ action: 'deny' });
      expect(w.navigate(url).blocked, url).toBe(true);
    }
    expect(w.open).not.toHaveBeenCalled();
    expect(warn.mock.calls.filter(([m]) => String(m).startsWith('[shell] refused'))).toHaveLength(2 * bad.length);
  });

  it.each([PACKAGED, DEV])('allows the own page (%s)', (page) => {
    const w = guarded(page);
    expect(w.navigate(page).blocked).toBe(false);
    expect(w.redirect(page).blocked).toBe(false);
    expect(w.open).not.toHaveBeenCalled();
  });
});

describe('openExternalSafely', () => {
  it('refuses other schemes and invalid addresses', async () => {
    const open = vi.fn(async () => undefined);
    const bad = ['file:///etc/passwd', 'javascript:alert(1)', 'mailto:s3cret@example.test', 'vscode://s3cret', 'data:text/html,x', '//example.test', 'nonsense s3cret', '', undefined, 7, { toString: () => LINK }];
    for (const url of bad) await openExternalSafely(url, open);
    expect(open).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(bad.length);
    for (const [message] of warn.mock.calls) {
      expect(message).toMatch(/^\[shell\] refused/);
      expect(message).not.toContain('s3cret');
    }
  });

  it('opens http and https, and logs an error of the operating system without the address', async () => {
    const open = vi.fn(async () => undefined);
    await openExternalSafely(' HTTP://exam\nple.test', open); // passed on as parsed, not as written
    await openExternalSafely(LINK, open);
    expect(open.mock.calls).toEqual([['http://example.test/'], [LINK]]);
    await expect(openExternalSafely(LINK, async () => { throw new Error(`no browser for ${LINK}`); })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/^\[shell\]/);
    expect(warn.mock.calls[0][0]).not.toContain('s3cret');
  });
});
