import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { StoryboardService } from '../../src/main/storyboards/StoryboardService';
import { DEFAULT_STORYBOARDS_CONFIG, type LinkIndex } from '../../src/shared/types/storyboards';
import { STEP_BODY, createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';

const index: LinkIndex = { api: ['shop-checkout-api#executeCommand'], events: ['CartMessage'], states: ['NEW -> PENDING'], requirements: ['FR-001'] };

function service(ws: StoryboardWorkspace) {
  return new StoryboardService({
    workspaceRoot: ws.root,
    kbPath: path.join(ws.root, 'knowledge-base'),
    config: DEFAULT_STORYBOARDS_CONFIG,
    linkIndex: { get: () => index },
  });
}

describe('StoryboardService.detail', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('returns the story with steps in story.md order, resolved illustrations, headings and revisions', () => {
    ws = createStoryboardWorkspace();
    ws.writeExample();
    const svc = service(ws);
    svc.scan();
    const result = svc.detail('place-order-mobile');
    if (!result.ok) throw new Error(result.message);
    const d = result.detail;
    expect(d.steps.map((s) => [s.index, s.id])).toEqual([[0, 'fill-cart'], [1, 'confirm-cart'], [2, 'request-payment']]);
    expect(d.lanes.map((l) => l.id)).toEqual(['customer', 'app', 'shop', 'payments']);
    expect(d.steps[1].illustrations).toEqual([
      { src: 'confirm-cart.excalidraw.svg', caption: 'Customer taps Buy', url: 'storyboard-asset://place-order-mobile/confirm-cart.excalidraw.svg', missing: false, editable: true },
    ]);
    expect(d.steps[2].extensions[0]).toMatchObject({ id: 'payment-declined', label: '3a', continueAt: { kind: 'end' } });
    expect(d.steps[0].headings.map((h) => h.anchor)).toEqual(['what-happens', 'business-rules', 'notes']);
    expect(d.headings.map((h) => h.text)).toEqual(['Summary', 'Scope and assumptions']);
    expect(d.revision).toMatch(/^\d+-[0-9a-f]{16}$/);
    expect(d.steps.every((s) => /^\d+-[0-9a-f]{16}$/.test(s.revision))).toBe(true);
    expect(d.problems).toEqual([]);
    expect(d.evidence).toBeNull();
  });

  it('a broken storyboard still opens and reports each problem', () => {
    ws = createStoryboardWorkspace();
    const dir = ws.writeExample();
    ws.write({
      // story lists a missing step; one step uses an undeclared lane, a missing image and an unknown link
      [`${dir}/story.md`]: md(
        { id: 'place-order-mobile', title: 'Broken', status: 'draft', lanes: [{ id: 'shop', label: 'Shop', kind: 'system' }], steps: ['fill-cart', 'ghost', 'request-payment'] },
        '\n## Summary\n\nBroken.\n',
      ),
      [`${dir}/steps/fill-cart.md`]: md(
        { id: 'fill-cart', title: 'Fill cart', kind: 'user', from: 'customer', to: 'shop', illustrations: [{ src: 'nope.png' }], links: { api: ['shop-checkout-api#nope'] } },
        STEP_BODY,
      ),
    });
    const svc = service(ws);
    svc.scan();
    const result = svc.detail('place-order-mobile');
    if (!result.ok) throw new Error(result.message);
    expect(result.detail.steps.map((s) => [s.id, s.readable])).toEqual([['fill-cart', true], ['ghost', false], ['request-payment', true]]);
    expect(result.detail.orphanSteps).toEqual(['confirm-cart']);
    const codes = result.detail.problems.map((p) => `${p.code}:${p.stepId}`);
    expect(codes).toEqual(expect.arrayContaining([
      'unknown-lane:fill-cart',
      'missing-illustration:fill-cart',
      'unresolved-link:fill-cart',
      'step-unreadable:ghost',
      'unknown-lane:request-payment',
      'orphan-step:confirm-cart',
    ]));
  });

  it('reports exactly one problem per defect, with its severity, for all 11 codes', () => {
    ws = createStoryboardWorkspace();
    const dir = 'knowledge-base/storyboards/d/all-defects';
    const lanes = [{ id: 'customer', label: 'Customer', kind: 'actor' }, { id: 'app', label: 'App', kind: 'channel' }];
    ws.write({
      [`${dir}/story.md`]: md({ id: 'all-defects', title: 'All defects', status: 'draft', lanes, steps: ['a', 'ghost', 'c', 'd'] }),
      [`${dir}/steps/a.md`]: md({
        id: 'a', title: 'A', kind: 'user', from: 'customer', to: 'app',
        illustrations: [{ src: 'missing.png' }],
        links: { api: ['shop-checkout-api#nope'] },
        in: [{ name: 'P', origin: { kind: 'unknown' } }],
        out: [{ name: 'Lost' }],
      }, STEP_BODY),
      [`${dir}/steps/c.md`]: md({
        id: 'c', title: 'C', kind: 'system', from: 'nobody', to: 'app',
        in: [{ name: 'Q', origin: { kind: 'step', ref: 'd' } }],
        extensions: [
          { id: 'jump', when: 'w', then: 't', continueAt: { kind: 'step', step: 'zzz' } },
          { id: 'back', when: 'w', then: 't', continueAt: { kind: 'step', step: 'a' } },
          { id: 'dup', when: 'w', then: 't', continueAt: { kind: 'end' } },
          { id: 'dup', when: 'w', then: 't', continueAt: { kind: 'end' } },
        ],
      }, STEP_BODY),
      [`${dir}/steps/d.md`]: md({ id: 'd', title: 'D', kind: 'system', from: 'app', to: 'customer' }, STEP_BODY),
      [`${dir}/steps/orphan.md`]: md({ id: 'orphan', title: 'Orphan', kind: 'system' }, STEP_BODY),
    });
    const svc = service(ws);
    svc.scan();
    const r = svc.detail('all-defects');
    if (!r.ok) throw new Error(r.message);
    expect(r.detail.problems.map((p) => `${p.code}:${p.severity}:${p.stepId}`).sort()).toEqual([
      'data-never-read:warning:a',
      'data-no-source:warning:a',
      'data-origin-unresolved:warning:c',
      'extension-backward-target:error:c',
      'extension-duplicate-id:error:c',
      'extension-unknown-target:error:c',
      'missing-illustration:warning:a',
      'orphan-step:warning:orphan',
      'step-unreadable:error:ghost',
      'unknown-lane:error:c',
      'unresolved-link:warning:a',
    ]);
  });

  it('refuses ids that the last scan does not know, and invalid ids', () => {
    ws = createStoryboardWorkspace();
    ws.writeExample();
    const svc = service(ws);
    expect(svc.detail('place-order-mobile')).toMatchObject({ ok: false, code: 'not-found' });
    svc.scan();
    for (const id of ['nope', '../place-order-mobile', 'knowledge-base/storyboards', '']) {
      expect(svc.detail(id)).toMatchObject({ ok: false, code: 'not-found' });
    }
  });

  it('gives illustrations with an unsafe src no URL and marks them missing', () => {
    ws = createStoryboardWorkspace();
    const dir = ws.writeExample();
    ws.write({
      [`${dir}/steps/fill-cart.md`]: md(
        { id: 'fill-cart', title: 'Fill cart', kind: 'user', illustrations: [{ src: '../assets/confirm-cart.excalidraw.svg' }, { src: '/etc/passwd' }] },
        STEP_BODY,
      ),
    });
    const svc = service(ws);
    svc.scan();
    const result = svc.detail('place-order-mobile');
    if (!result.ok) throw new Error(result.message);
    expect(result.detail.steps[0].illustrations.map((i) => [i.url, i.missing])).toEqual([[null, true], [null, true]]);
  });
});
