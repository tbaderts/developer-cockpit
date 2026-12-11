import * as fs from 'fs';
import * as path from 'path';

const COCKPIT_ROOT = path.resolve(__dirname, '..');
export const EXCALIDRAW_SVG = fs.readFileSync(path.join(COCKPIT_ROOT, 'test', 'fixtures', 'storyboards', 'excalidraw-export.excalidraw.svg'), 'utf8');
export const STORYBOARDS = path.join('knowledge-base', 'storyboards');

/** Writes a small storyboard (two steps, one Excalidraw sketch) into a temporary workspace. */
export function seedStoryboard(workspace: string): string {
  const dir = path.join(workspace, STORYBOARDS, 'retail', 'place-an-order');
  const files: Record<string, string> = {
    'story.md': [
      '---',
      'id: place-an-order',
      'title: Place an order',
      'domain: retail',
      'status: draft',
      'lanes:',
      '  - { id: customer, label: Customer, kind: actor }',
      '  - { id: shop, label: Shop, kind: system }',
      'steps:',
      '  - fill-cart',
      '  - confirm-cart',
      '---',
      '',
      '## Summary',
      '',
      'The customer places an order.',
      '',
    ].join('\n'),
    'steps/fill-cart.md': '---\nid: fill-cart\ntitle: Fill cart\nkind: user\nfrom: customer\nto: shop\n---\n\n## What happens\n\nThe customer adds items to the cart.\n',
    'steps/confirm-cart.md': '---\nid: confirm-cart\ntitle: Confirm cart\nkind: user\nfrom: customer\nto: shop\nillustrations:\n  - src: confirm-cart.excalidraw.svg\n    caption: Customer taps Buy\n---\n\n## What happens\n\nThe customer accepts.\n',
    'assets/confirm-cart.excalidraw.svg': EXCALIDRAW_SVG,
  };
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

/** The built renderer chunk that contains Excalidraw (Rollup names it after a module, so find it by content). */
export function excalidrawChunk(): string {
  const assets = path.join(COCKPIT_ROOT, 'dist', 'renderer', 'assets');
  const name = fs.readdirSync(assets).find((f) => f.endsWith('.js') && fs.readFileSync(path.join(assets, f), 'utf8').includes('EXCALIDRAW_ASSET_PATH'));
  if (!name) throw new Error('no Excalidraw chunk in dist/renderer/assets; run npm run build');
  return name;
}

export const isRemote = (url: string) => /^https?:/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(url);
