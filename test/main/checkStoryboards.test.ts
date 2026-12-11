import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { runCheck } from '../../src/main/storyboards/cli/checkStoryboards';
import { createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';

function run(ws: StoryboardWorkspace, strict: boolean) {
  const lines: string[] = [];
  const code = runCheck({ workspace: ws.root, strict, env: {}, out: (l) => lines.push(l) });
  return { code, text: lines.join('\n') };
}

/** A clean storyboard with an evidence card pinned to the current commit. */
function evidenced() {
  const ws = createStoryboardWorkspace({ git: true });
  ws.write({ 'shop-api/src/Main.java': 'class Main {}\n', 'knowledge-base/domain/order.md': md({ title: 'Order' }) });
  const dir = ws.writeExample();
  ws.git('add', '.');
  ws.git('commit', '-q', '-m', 'base');
  const commit = ws.git('rev-parse', '--short', 'HEAD');
  ws.write({
    [`${dir}/story.card.yaml`]: stringify({
      id: 'place-order-mobile',
      kb_links: ['/domain/order.md'],
      evidence: { repos: [{ module: 'shop-api', commit }], sources: [{ module: 'shop-api', path: 'src/Main.java', line: 1 }] },
    }),
  });
  return { ws, dir };
}

describe('check:storyboards', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('passes both modes for a clean, evidenced corpus and lists provenance', () => {
    ({ ws } = evidenced());
    const normal = run(ws, false);
    expect(normal.code).toBe(0);
    expect(normal.text).toMatch(/place-order-mobile\s+draft\s+trust=evidenced\s+drift=current\s+0 error\(s\), 0 warning\(s\)/);
    expect(run(ws, true).code).toBe(0);
  });

  it('normal mode fails on a structural error', () => {
    let dir: string;
    ({ ws, dir } = evidenced());
    ws.write({ [`${dir}/steps/fill-cart.md`]: ws.read(`${dir}/steps/fill-cart.md`).replace('from: customer', 'from: nobody') });
    const r = run(ws, false);
    expect(r.code).toBe(1);
    expect(r.text).toContain('unknown-lane');
  });

  it('normal mode fails on scan errors and on broken evidence', () => {
    let dir: string;
    ({ ws, dir } = evidenced());
    ws.write({ ['knowledge-base/storyboards/bad/x/story.md']: '---\nid: [oops\n---\n' });
    expect(run(ws, false)).toMatchObject({ code: 1 });
    ws.write({ ['knowledge-base/storyboards/bad/x/story.md']: md({ id: 'x', title: 'X', status: 'draft', lanes: [], steps: [] }) });
    expect(run(ws, false).code).toBe(0);
    ws.write({ [`${dir}/story.card.yaml`]: ws.read(`${dir}/story.card.yaml`).replace('/domain/order.md', '/domain/missing.md') });
    const r = run(ws, false);
    expect(r.code).toBe(1);
    expect(r.text).toContain('kb-link-missing');
  });

  it('strict mode also fails on warnings, drift and unevidenced storyboards; normal mode does not', () => {
    let dir: string;
    ({ ws, dir } = evidenced());
    // a warning: an unread output
    ws.write({ [`${dir}/steps/request-payment.md`]: ws.read(`${dir}/steps/request-payment.md`).replace('- name: Payment request\n    final: true', '- name: Payment request') });
    expect(run(ws, false).code).toBe(0);
    expect(run(ws, true).code).toBe(1);
    ws.write({ [`${dir}/steps/request-payment.md`]: ws.read(`${dir}/steps/request-payment.md`).replace('- name: Payment request\n', '- name: Payment request\n    final: true\n') });
    expect(run(ws, true).code).toBe(0);

    // drift: a committed change to the cited line
    ws.write({ 'shop-api/src/Main.java': 'class Main { int x; }\n' });
    ws.git('commit', '-q', '-am', 'change');
    expect(run(ws, false).code).toBe(0);
    const drifted = run(ws, true);
    expect(drifted.code).toBe(1);
    expect(drifted.text).toContain('drift=drifted');

    // unevidenced: no card at all
    fs.rmSync(path.join(ws.root, dir, 'story.card.yaml'));
    expect(run(ws, false).code).toBe(0);
    expect(run(ws, true).text).toContain('trust=unevidenced');
    expect(run(ws, true).code).toBe(1);
  });
});
