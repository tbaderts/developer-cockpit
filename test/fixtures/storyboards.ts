import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { stringify } from 'yaml';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'storyboards');

/** Whether this OS lets the test process create file symlinks (Windows needs Developer Mode). */
export const FILE_SYMLINKS: boolean = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-symlink-probe-'));
  try {
    fs.writeFileSync(path.join(dir, 'a'), '');
    fs.symlinkSync(path.join(dir, 'a'), path.join(dir, 'b'), 'file');
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();

/** A real SVG exported by Excalidraw 0.18 (embedded scene, inlined data:font). */
export const EXCALIDRAW_SVG = fs.readFileSync(path.join(FIXTURES, 'excalidraw-export.excalidraw.svg'), 'utf8');

/** Markdown with YAML front matter, written the way an author would. */
export function md(frontMatter: Record<string, unknown>, body = ''): string {
  return `---\n${stringify(frontMatter)}---\n${body}`;
}

export const STEP_BODY = '\n## What happens\n\nSomething happens.\n\n## Business rules\n\n- A rule.\n\n## Notes\n\n- A note.\n';

export const EXAMPLE_LANES = [
  { id: 'customer', label: 'Customer', kind: 'actor' },
  { id: 'app', label: 'Mobile App', kind: 'channel' },
  { id: 'shop', label: 'Shop', kind: 'system' },
  { id: 'payments', label: 'Payment provider', kind: 'external' },
];

export interface StoryboardWorkspace {
  /** Workspace root (what `general.workspaceRoot` points at). */
  root: string;
  /** `<root>/knowledge-base/storyboards`, the default storyboard root. */
  storyboards: string;
  /** Whether this OS lets the test process create file symlinks (Windows needs Developer Mode). */
  symlinks: boolean;
  /** Writes files relative to the workspace root, creating folders. */
  write(files: Record<string, string | Buffer>): void;
  read(rel: string): string;
  /**
   * Creates `link` (relative to root) pointing at `target` (relative to root). Folder links always
   * work (a junction on Windows, which needs no privilege); returns false when a file symlink is not
   * allowed here.
   */
  symlink(target: string, link: string, type?: 'file' | 'dir'): boolean;
  /** Writes the example story `place-order-mobile` (SPEC-0014's shape) under `<storyboards>/<domain>/<id>`. */
  writeExample(opts?: { id?: string; domain?: string; title?: string; root?: string }): string;
  git(...args: string[]): string;
  cleanup(): void;
}

export function createStoryboardWorkspace(opts: { git?: boolean } = {}): StoryboardWorkspace {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-storyboards-')));
  const storyboards = path.join(root, 'knowledge-base', 'storyboards');
  fs.mkdirSync(storyboards, { recursive: true });

  const write = (files: Record<string, string | Buffer>) => {
    for (const [rel, content] of Object.entries(files)) {
      const file = path.join(root, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
    }
  };

  const git = (...args: string[]): string => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
    return r.stdout.trim();
  };

  const symlinks = FILE_SYMLINKS;

  const ws: StoryboardWorkspace = {
    root,
    storyboards,
    symlinks,
    write,
    read: (rel) => fs.readFileSync(path.join(root, rel), 'utf8'),
    symlink(target, link, type = 'file') {
      fs.mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
      if (type === 'dir') {
        fs.symlinkSync(path.join(root, target), path.join(root, link), process.platform === 'win32' ? 'junction' : 'dir');
        return true;
      }
      if (!symlinks) return false;
      fs.symlinkSync(path.join(root, target), path.join(root, link), 'file');
      return true;
    },
    writeExample({ id = 'place-order-mobile', domain = 'retail', title = 'Place an order via mobile app', root: sbRoot = 'knowledge-base/storyboards' } = {}) {
      const dir = `${sbRoot}/${domain}/${id}`;
      write({
        [`${dir}/story.md`]: md(
          { id, title, domain, status: 'draft', owner: 'analyst-id', tags: ['retail', 'mobile'], lanes: EXAMPLE_LANES, steps: ['fill-cart', 'confirm-cart', 'request-payment'] },
          '\n## Summary\n\nThe customer fills a cart and confirms it, after which the shop requests the payment.\n\n## Scope and assumptions\n\n- The customer is onboarded.\n',
        ),
        [`${dir}/steps/fill-cart.md`]: md(
          { id: 'fill-cart', title: 'Fill cart', kind: 'user', from: 'customer', to: 'app', out: [{ name: 'Cart', shape: '{ price, expiry }' }] },
          STEP_BODY,
        ),
        [`${dir}/steps/confirm-cart.md`]: md(
          {
            id: 'confirm-cart', title: 'Confirm cart', kind: 'user', from: 'customer', to: 'app',
            illustrations: [{ src: 'confirm-cart.excalidraw.svg', caption: 'Customer taps Buy' }],
            in: [{ name: 'Cart', origin: { kind: 'step', ref: 'fill-cart' } }],
            out: [{ name: 'Order', shape: '{ id, side, quantity, price }' }],
          },
          STEP_BODY,
        ),
        [`${dir}/steps/request-payment.md`]: md(
          {
            id: 'request-payment', title: 'Request payment', kind: 'system', from: 'shop', to: 'payments',
            links: { api: ['shop-checkout-api#executeCommand'], events: ['CartMessage'], states: ['NEW -> PENDING'], requirements: ['FR-001'] },
            in: [{ name: 'Order', origin: { kind: 'step', ref: 'confirm-cart' } }],
            out: [{ name: 'Payment request', final: true }],
            extensions: [
              {
                id: 'payment-declined', when: 'The payment provider declines the payment', then: 'The shop records the rejection and notifies operations.',
                continueAt: { kind: 'end' }, out: [{ name: 'Operations alert', final: true }],
              },
            ],
          },
          STEP_BODY,
        ),
        [`${dir}/assets/confirm-cart.excalidraw.svg`]: EXCALIDRAW_SVG,
      });
      return dir;
    },
    git,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };

  if (opts.git) {
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'Test');
    git('config', 'core.autocrlf', 'false');
  }
  return ws;
}

/** Hash of every file under a folder, to prove that a rejected operation changed nothing. */
export function treeSnapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p).replace(/\\/g, '/')] = `${fs.statSync(p).mtimeMs}:${fs.readFileSync(p).toString('base64')}`;
    }
  };
  walk(dir);
  return out;
}
