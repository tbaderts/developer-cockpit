import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { StoryboardService } from '../../src/main/storyboards/StoryboardService';
import { FOREIGN_ROOT } from '../fixtures/workspace';
import { DEFAULT_STORYBOARDS_CONFIG, type StoryboardsConfig } from '../../src/shared/types/storyboards';
import { EXAMPLE_LANES, FILE_SYMLINKS, STEP_BODY, createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';

const SB = 'knowledge-base/storyboards';

function service(ws: StoryboardWorkspace, config: Partial<StoryboardsConfig> = {}) {
  return new StoryboardService({ workspaceRoot: ws.root, kbPath: path.join(ws.root, 'knowledge-base'), config: { ...DEFAULT_STORYBOARDS_CONFIG, ...config } });
}

function minimalStory(id: string, title: string, extra: Record<string, unknown> = {}) {
  return md({ id, title, status: 'stable', lanes: EXAMPLE_LANES, steps: ['only'], ...extra }, '\n## Summary\n\nShort summary.\n');
}
const onlyStep = md({ id: 'only', title: 'The only step', kind: 'system', from: 'shop', to: 'payments' }, STEP_BODY);

describe('StoryboardService', () => {
  it('does not throw when the workspace root does not exist; the scan degrades to an empty catalogue', () => {
    // Regression: a bad/foreign workspace root used to throw in the constructor (realpathSync) and
    // could take the app down during storyboard setup.
    const svc = new StoryboardService({ workspaceRoot: FOREIGN_ROOT, kbPath: path.join(FOREIGN_ROOT, 'knowledge-base'), config: DEFAULT_STORYBOARDS_CONFIG });
    const scan = svc.scan();
    expect(scan.catalogue).toEqual([]);
  });
});

describe('StoryboardService.scan', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('discovers roots, nested domains and cardless stories; reports duplicate, symlink, oversized and missing roots', () => {
    ws = createStoryboardWorkspace();
    ws.writeExample({ domain: 'online/retail' });
    ws.write({
      [`${SB}/accounts/close-an-account/story.md`]: minimalStory('close-an-account', 'Close an account', { domain: 'accounts' }),
      [`${SB}/accounts/close-an-account/steps/only.md`]: onlyStep,
      [`${SB}/accounts/a-duplicate/story.md`]: minimalStory('dup', 'Duplicate one', { domain: 'accounts' }),
      [`${SB}/accounts/a-duplicate/steps/only.md`]: onlyStep,
      ['docs/storyboards/assistance/phone-order/story.md']: minimalStory('phone-order', 'Phone order via support desk', { domain: 'assistance' }),
      ['docs/storyboards/assistance/phone-order/steps/only.md']: onlyStep,
      ['docs/storyboards/assistance/dup/story.md']: minimalStory('dup', 'Duplicate two', { domain: 'assistance' }),
      ['docs/storyboards/assistance/dup/steps/only.md']: onlyStep,
      [`${SB}/big/huge/story.md`]: minimalStory('huge', 'Huge', { padding: 'x'.repeat(5000) }),
      ['outside/linked-story/story.md']: minimalStory('linked-story', 'Linked'),
    });
    ws.symlink('outside/linked-story', `${SB}/linked-story`, 'dir');

    const result = service(ws, { roots: [SB, 'docs/storyboards', 'nope/storyboards'], maxSourceBytes: 4096 }).scan();

    expect(result.catalogue.map((s) => [s.domain, s.title])).toEqual([
      ['accounts', 'Close an account'],
      ['assistance', 'Phone order via support desk'],
      ['online/retail', 'Place an order via mobile app'],
    ]);
    const mobileOrder = result.catalogue.find((s) => s.id === 'place-order-mobile')!;
    expect(mobileOrder).toMatchObject({
      title: 'Place an order via mobile app',
      description: 'The customer fills a cart and confirms it, after which the shop requests the payment.',
      status: 'draft',
      owner: 'analyst-id',
      tags: ['retail', 'mobile'],
      sourcePath: `${SB}/online/retail/place-order-mobile`,
      stepCount: 3,
      stepTitles: ['Fill cart', 'Confirm cart', 'Request payment'],
      thumbnails: [null, 'storyboard-asset://place-order-mobile/confirm-cart.excalidraw.svg', null],
      trust: 'unevidenced',
      drift: 'none',
      hasCard: false,
    });
    expect(mobileOrder.modified).toBeGreaterThan(0);

    const errors = result.errors.map((e) => [e.code, e.path]).sort();
    expect(errors).toEqual([
      ['duplicate-id', 'docs/storyboards/assistance/dup/story.md'],
      ['duplicate-id', `${SB}/accounts/a-duplicate/story.md`],
      ['missing-root', 'nope/storyboards'],
      ['oversized', `${SB}/big/huge/story.md`],
      ['symlink', `${SB}/linked-story`],
    ]);
    expect(result.roots.map((r) => r.label)).toEqual([SB, 'docs/storyboards']);
    expect(result.roots.every((r) => /^[0-9a-f]{12}$/.test(r.rootId))).toBe(true);
  });

  it('expands * segments, skips _templates, _library and dot folders', () => {
    ws = createStoryboardWorkspace();
    ws.write({
      ['team-a/proj/docs/storyboards/d/s1/story.md']: minimalStory('s1', 'One'),
      ['team-b/proj/docs/storyboards/d/s2/story.md']: minimalStory('s2', 'Two'),
      [`${SB}/_templates/story.md`]: minimalStory('template', 'Template'),
      [`${SB}/_library/x/story.md`]: minimalStory('library', 'Library'),
      [`${SB}/.hidden/x/story.md`]: minimalStory('hidden', 'Hidden'),
    });
    const result = service(ws, { roots: ['*/*/docs/storyboards', SB] }).scan();
    expect(result.catalogue.map((s) => s.id).sort()).toEqual(['s1', 's2']);
    expect(result.roots.map((r) => r.label)).toEqual(['team-a/proj/docs/storyboards', 'team-b/proj/docs/storyboards', SB]);
    expect(result.errors).toEqual([]);
  });

  it('reports malformed story front matter without dropping the others', () => {
    ws = createStoryboardWorkspace();
    ws.writeExample();
    ws.write({
      [`${SB}/bad/yaml/story.md`]: '---\nid: [unclosed\n---\nbody',
      [`${SB}/bad/no-id/story.md`]: md({ title: 'No id' }),
      [`${SB}/bad/bad-id/story.md`]: md({ id: 'Bad Id', title: 'x' }),
    });
    const result = service(ws).scan();
    expect(result.catalogue.map((s) => s.id)).toEqual(['place-order-mobile']);
    expect(result.errors.map((e) => e.code)).toEqual(['malformed-story', 'malformed-story', 'malformed-story']);
  });

  it('lets an evidence card supply title, description, status and tags; a malformed card is a scan error', () => {
    ws = createStoryboardWorkspace();
    const dir = ws.writeExample();
    ws.write({ [`${dir}/story.card.yaml`]: 'id: place-order-mobile\ntitle: "Card title"\ndescription: "From the card."\nstatus: stable\ntags: [card]\n' });
    ws.writeExample({ id: 'other', domain: 'x', title: 'Other' });
    ws.write({ [`${SB}/x/other/story.card.yaml`]: 'id: [broken' });

    const result = service(ws).scan();
    const mobileOrder = result.catalogue.find((s) => s.id === 'place-order-mobile')!;
    expect(mobileOrder).toMatchObject({ title: 'Card title', description: 'From the card.', status: 'stable', tags: ['card'], hasCard: true, trust: 'evidenced' });
    const other = result.catalogue.find((s) => s.id === 'other')!;
    expect(other).toMatchObject({ hasCard: true, brokenEvidence: true, trust: 'unevidenced' });
    expect(result.errors).toEqual([expect.objectContaining({ code: 'malformed-card', path: `${SB}/x/other/story.card.yaml` })]);
  });

  it('returns an empty catalogue when disabled', () => {
    ws = createStoryboardWorkspace();
    ws.writeExample();
    const result = service(ws, { enabled: false }).scan();
    expect(result).toMatchObject({ enabled: false, catalogue: [], errors: [], roots: [] });
  });

  it.skipIf(!FILE_SYMLINKS)('reports a symlinked story.md', () => {
    ws = createStoryboardWorkspace();
    ws.write({ ['outside/story.md']: minimalStory('sneaky', 'Sneaky') });
    fs.mkdirSync(path.join(ws.storyboards, 'd', 'sneaky'), { recursive: true });
    ws.symlink('outside/story.md', `${SB}/d/sneaky/story.md`);
    const result = service(ws).scan();
    expect(result.catalogue).toEqual([]);
    expect(result.errors.map((e) => e.code)).toEqual(['symlink']);
  });
});
