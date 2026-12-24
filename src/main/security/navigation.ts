import type { WebContents } from 'electron';

/** Hands an address to the operating system (`shell.openExternal`). */
export type OpenExternal = (url: string) => Promise<unknown>;

/** Chromium writes a Windows drive letter in capitals, Node as it was typed. */
const pathOf = (url: URL): string => url.pathname.replace(/^\/[a-z]:/, (drive) => drive.toUpperCase());

/** True if `url` is the cockpit's own page, ignoring section and query. */
export function isOwnPage(url: string, pageUrl: string): boolean {
  if (!URL.canParse(url)) return false;
  const target = new URL(url);
  const page = new URL(pageUrl);
  return target.protocol === page.protocol && target.host === page.host && pathOf(target) === pathOf(page);
}

/**
 * Opens an http(s) address in the user's browser. Anything else could start a program or open a local
 * file, so it is refused. Logs name the scheme only (an address may hold a token). Never throws.
 */
export async function openExternalSafely(url: unknown, open: OpenExternal): Promise<void> {
  const parsed = typeof url === 'string' && URL.canParse(url) ? new URL(url) : null;
  const protocol = parsed?.protocol;
  if (!parsed || (protocol !== 'http:' && protocol !== 'https:')) {
    console.warn(`[shell] refused to open ${protocol ? `a ${protocol} address` : 'an invalid address'}, only http and https are opened`);
    return;
  }
  try {
    await open(parsed.href); // as checked, not as written
  } catch (err) {
    console.warn(`[shell] could not open the address: ${(err as Error).message.replaceAll(parsed.href, '<address>')}`);
  }
}

/**
 * Keeps a window on the cockpit's page: any page shown in it gets the API from preload (DC-0014).
 * A link to the web opens in the browser instead; other addresses are blocked.
 */
export function guardWindow(contents: Pick<WebContents, 'on' | 'setWindowOpenHandler'>, pageUrl: string, open: OpenExternal): void {
  const page = new URL(pageUrl);
  /** Relative links lead to the cockpit's own server in development; they open nothing, as when packaged. */
  const openLink = (url: string) => {
    if (page.protocol !== 'file:' && URL.canParse(url) && new URL(url).origin === page.origin) return;
    void openExternalSafely(url, open);
  };
  contents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: 'deny' };
  });
  // Covers links, scripts and dropped files, in the page and in frames. A change of #section does not fire it.
  contents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame && isOwnPage(event.url, pageUrl)) return;
    event.preventDefault();
    if (event.isMainFrame) openLink(event.url);
  });
  contents.on('will-redirect', (event) => {
    if (!isOwnPage(event.url, pageUrl)) event.preventDefault();
  });
}
