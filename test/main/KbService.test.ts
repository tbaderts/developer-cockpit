import { afterEach, describe, expect, it, vi } from 'vitest';
import * as path from 'path';
import { KbService } from '../../src/main/services/KbService';
import * as fs from 'fs';
import { createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';

describe('KbService', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('skips the storyboards folder, which is not part of the OKF bundle', async () => {
    ws = createStoryboardWorkspace();
    ws.writeExample();
    ws.write({
      'knowledge-base/domain/order.md': md({ title: 'Order' }, '\n# Order\n'),
      'knowledge-base/domain/storyboards/not-the-root.md': md({ title: 'Nested name only' }),
    });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'));
    await kb.scan();
    const titles = kb.getCategories().map((c) => c.name);
    expect(titles).toContain('domain');
    expect(titles).not.toContain('storyboards');
    expect(kb.getDocument('domain/order.md')?.title).toBe('Order');
    expect(kb.getDocument('domain/storyboards/not-the-root.md')).toBeDefined();
    expect(kb.search('Fill cart')).toEqual([]);
  });

  it('scans additional roots under their own name, next to the main knowledge base', async () => {
    ws = createStoryboardWorkspace();
    ws.write({
      'knowledge-base/domain/order.md': md({ title: 'Order' }, '\n# Order\n'),
      'wiki-src/index.md': '# Index\n',
      'wiki-src/shop-api/command-processing.md': md({ title: 'Command Intake', type: 'system' }, '\n# Command Intake\nThe dispatcher routes every flibbertigibbet.\n'),
      'wiki-src/.claims/shop-api/command-processing.json': '{}',
    });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
    await kb.scan();

    // the main knowledge base keeps its paths; the additional root is a top-level folder named after it
    expect(kb.getDocument('domain/order.md')?.title).toBe('Order');
    const wikiDoc = kb.getDocument('openwiki/shop-api/command-processing.md');
    expect(wikiDoc?.title).toBe('Command Intake');
    expect(wikiDoc?.path).toBe(path.join(ws.root, 'wiki-src', 'shop-api', 'command-processing.md'));
    expect(wikiDoc?.category).toBe('openwiki');

    const wiki = kb.getCategories().find((c) => c.id === 'openwiki');
    expect(wiki).toMatchObject({ name: 'openwiki', path: path.join(ws.root, 'wiki-src'), documentCount: 1 });
    expect(wiki?.subcategories.map((c) => [c.id, c.path])).toEqual([['openwiki/shop-api', path.join(ws.root, 'wiki-src', 'shop-api')]]);
    expect(kb.getDocuments('openwiki/shop-api').map((d) => d.title)).toEqual(['Command Intake']);

    // search and the type view cover it; dot-folders such as .claims are not scanned
    expect(kb.search('Command Intake').map((r) => r.document.relativePath)).toEqual(['openwiki/shop-api/command-processing.md']);
    expect(kb.getTypeGroups().map((g) => g.type)).toContain('system');
    expect(kb.getDocument('openwiki/.claims/shop-api/command-processing.json')).toBeUndefined();
  });

  it('a missing additional root is skipped, and the main knowledge base still loads', async () => {
    ws = createStoryboardWorkspace();
    ws.write({ 'knowledge-base/domain/order.md': md({ title: 'Order' }) });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'nope') }]);
    await kb.scan();
    expect(kb.getDocument('domain/order.md')).toBeDefined();
    expect(kb.getCategories().map((c) => c.id)).not.toContain('openwiki');
  });

  it('folders nest at every depth and list only their own documents (SPEC-0061)', async () => {
    ws = createStoryboardWorkspace();
    ws.write({
      'knowledge-base/index.md': '---\nokf_version: "0.2"\n---\n# KB\n',
      'knowledge-base/log.md': '# Log\n',
      'knowledge-base/okf-conventions.md': md({ title: 'Conventions' }),
      'knowledge-base/domain/index.md': '# Domain\n',
      'knowledge-base/domain/model/index.md': '# Model\n',
      'knowledge-base/domain/model/order.md': md({ title: 'Order' }),
      'knowledge-base/domain/concepts/checkout.md': md({ title: 'Checkout' }),
      'knowledge-base/capabilities/cart-checkout.md': md({ title: 'Cart Checkout' }),
      'knowledge-base/capabilities/use-cases/UC-001-submit-order.md': md({ title: 'Submit an order' }),
      'knowledge-base/archive/old.md': md({ title: 'Old', status: 'deprecated' }),
    });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'));
    await kb.scan();
    const tree = kb.getCategories();
    const domain = tree.find((c) => c.name === 'domain')!;
    expect(domain.id).toBe('domain');
    expect(domain.documentCount).toBe(2); // index.md files are navigation, not documents
    expect(domain.subcategories.map((c) => [c.id, c.name, c.documentCount])).toEqual([
      ['domain/concepts', 'concepts', 1],
      ['domain/model', 'model', 1],
    ]);
    const caps = tree.find((c) => c.name === 'capabilities')!;
    expect(caps.subcategories.map((c) => c.id)).toEqual(['capabilities/use-cases']);
    // documents of a folder are only its own, never its sub-folders'
    expect(kb.getDocuments('domain')).toEqual([]);
    expect(kb.getDocuments('domain/model').map((d) => d.title)).toEqual(['Order']);
    expect(kb.getDocuments('capabilities').map((d) => d.title)).toEqual(['Cart Checkout']);
    expect(kb.getDocuments('root').map((d) => d.title)).toEqual(['Conventions']);
    expect(tree.map((c) => c.name)).toEqual(['archive', 'capabilities', 'domain', 'root']);
    // navigation files stay searchable and readable
    expect(kb.getDocument('domain/index.md')).toBeDefined();
  });

  it('groups documents by OKF type, as the KB explorer does', async () => {
    ws = createStoryboardWorkspace();
    ws.write({
      'knowledge-base/index.md': '# KB\n',
      'knowledge-base/domain/index.md': md({ type: 'Domain Concept', title: 'Domain' }),
      'knowledge-base/domain/order.md': md({ type: 'Domain Concept', title: 'Order', status: 'stable' }),
      'knowledge-base/domain/fill.md': md({ type: 'Domain Concept', title: 'Fill' }),
      'knowledge-base/capabilities/capture.md': md({ type: 'Capability', title: 'Cart Checkout', maturity: 'implemented' }),
      'knowledge-base/capabilities/quotes.md': md({ type: 'Capability', title: 'Quotes', maturity: 'planned' }),
      'knowledge-base/capabilities/order-history.md': md({ type: 'Capability', title: 'Order history', maturity: 'partial' }),
      'knowledge-base/capabilities/req/FR-002.md': md({ type: 'Requirement', id: 'FR-002', title: 'Amend' }),
      'knowledge-base/capabilities/req/FR-001.md': md({ type: 'Requirement', id: 'FR-001', title: 'Submit' }),
      'knowledge-base/capabilities/req/NFR-001.md': md({ type: 'Requirement', id: 'NFR-001', title: 'Idempotent' }),
      'knowledge-base/capabilities/use-cases/UC-001.md': md({ type: 'Use Case', title: 'Submit an order' }),
      'knowledge-base/notes.md': md({ title: 'Loose note' }),
      'knowledge-base/archive/old.md': md({ type: 'Domain Concept', title: 'Old', status: 'deprecated' }),
    });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'));
    await kb.scan();

    const groups = kb.getTypeGroups();

    // structured types first, in the conventions' order; documents without a type last
    expect(groups.map((g) => [g.type, g.count])).toEqual([
      ['Capability', 3], ['Requirement', 3], ['Use Case', 1], ['Domain Concept', 3], ['Untyped', 1],
    ]);
    const labelsAndTitles = (type: string) =>
      groups.find((g) => g.type === type)!.subgroups.map((s) => [s.label, s.documents.map((d) => d.label)]);
    // capabilities by maturity, requirements functional / non-functional in id order, ids leading
    expect(labelsAndTitles('Capability')).toEqual([
      ['implemented', ['Cart Checkout']], ['partial', ['Order history']], ['planned', ['Quotes']],
    ]);
    expect(labelsAndTitles('Requirement')).toEqual([
      ['Functional', ['FR-001 Submit', 'FR-002 Amend']], ['Non-functional', ['NFR-001 Idempotent']],
    ]);
    // a folder's index.md is navigation, not a concept; deprecated documents stay, marked
    expect(labelsAndTitles('Domain Concept')).toEqual([['Domain Concept', ['Fill', 'Old', 'Order']]]);
    const order = groups.find((g) => g.type === 'Domain Concept')!.subgroups[0].documents.find((d) => d.label === 'Order')!;
    expect(order).toEqual({ path: expect.stringContaining('order.md'), relativePath: 'domain/order.md', label: 'Order', status: 'stable' });
    // an entry carries what the tree shows, not the document's content
    expect(Object.keys(order)).not.toContain('content');
  });

  describe('knowledge bases in the folder tree (SPEC-0083)', () => {
    function twoBases() {
      ws = createStoryboardWorkspace();
      ws.write({
        'shop-knowledge-base/index.md': '# KB\n',
        'shop-knowledge-base/okf-conventions.md': md({ title: 'Conventions' }),
        'shop-knowledge-base/domain/index.md': '# Domain\n',
        'shop-knowledge-base/domain/model/order.md': md({ title: 'Order' }),
        'shop-knowledge-base/capabilities/cart-checkout.md': md({ title: 'Cart Checkout' }),
        'wiki-src/index.md': '# Wiki\n',
        'wiki-src/quickstart.md': md({ title: 'Quickstart' }),
        'wiki-src/shop-api/command-processing.md': md({ title: 'Command Intake' }),
        'wiki-src/shop-api/notifications.md': md({ title: 'Notifications' }),
      });
      return new KbService(path.join(ws.root, 'shop-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
    }

    it('groups the folder tree by knowledge base, main root first (SPEC-0083)', async () => {
      const kb = twoBases();
      await kb.scan();
      const bases = kb.getBases();

      // AC-1: main base first, then the additional root, both available
      expect(bases.map((b) => [b.name, b.available])).toEqual([
        ['shop-knowledge-base', true],
        ['openwiki', true],
      ]);
      const [main, wiki] = bases;
      // the main base keeps its folders and its root folder; the additional root is not among them
      expect(main.categories.map((c) => c.id)).toEqual(['capabilities', 'domain', 'root']);
      // the additional root's own folder is removed: its sub-folders, then its root-level documents in `root`
      expect(wiki.categories.map((c) => [c.id, c.name, c.documentCount])).toEqual([
        ['openwiki/shop-api', 'shop-api', 2],
        ['openwiki', 'root', 1],
      ]);
      expect(wiki.categories[1].path).toBe(path.join(ws.root, 'wiki-src'));

      // AC-2: documents open under their unchanged paths, from the additional root's folder
      expect(kb.getDocuments('openwiki/shop-api').map((d) => d.relativePath)).toEqual([
        'openwiki/shop-api/command-processing.md',
        'openwiki/shop-api/notifications.md',
      ]);
      expect(kb.getDocuments('openwiki').map((d) => d.title)).toEqual(['Quickstart']);
      expect(kb.getDocument('openwiki/shop-api/notifications.md')?.path).toBe(path.join(ws.root, 'wiki-src', 'shop-api', 'notifications.md'));

      // AC-6: counts per base without navigation files, adding up to every scanned document
      expect(main.documentCount).toBe(3);
      expect(wiki.documentCount).toBe(3);
      const scanned = kb.getTypeGroups().reduce((n, g) => n + g.count, 0);
      expect(main.documentCount + wiki.documentCount).toBe(scanned);
    });

    it('lists a missing additional root as unavailable (SPEC-0083)', async () => {
      ws = createStoryboardWorkspace();
      ws.write({ 'shop-knowledge-base/domain/order.md': md({ title: 'Order' }) });
      const kb = new KbService(path.join(ws.root, 'shop-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'nope') }]);
      await kb.scan();
      const bases = kb.getBases();
      expect(bases[0]).toMatchObject({ name: 'shop-knowledge-base', available: true, documentCount: 1 });
      expect(bases[1]).toEqual({ name: 'openwiki', available: false, documentCount: 0, categories: [] });
    });

    it('an additional root without documents is available but empty (SPEC-0083 review)', async () => {
      ws = createStoryboardWorkspace();
      ws.write({ 'shop-knowledge-base/domain/order.md': md({ title: 'Order' }), 'wiki-src/notes.txt': 'not markdown\n' });
      const kb = new KbService(path.join(ws.root, 'shop-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
      await kb.scan();
      expect(kb.getBases()[1]).toEqual({ name: 'openwiki', available: true, documentCount: 0, categories: [] });
    });

    it("a single knowledge base is one base with today's categories (SPEC-0083)", async () => {
      ws = createStoryboardWorkspace();
      ws.write({
        'shop-knowledge-base/okf-conventions.md': md({ title: 'Conventions' }),
        'shop-knowledge-base/domain/model/order.md': md({ title: 'Order' }),
      });
      const kb = new KbService(path.join(ws.root, 'shop-knowledge-base'));
      await kb.scan();
      const bases = kb.getBases();
      expect(bases).toHaveLength(1);
      expect(bases[0]).toMatchObject({ name: 'shop-knowledge-base', available: true, documentCount: 2 });
      expect(bases[0].categories).toEqual(kb.getCategories());
    });
  });

  describe('scope statistics for the health panel (DC-0001)', () => {
    function scopedBases() {
      ws = createStoryboardWorkspace();
      ws.write({
        'kb/index.md': '# KB\n',
        'kb/okf-conventions.md': md({ title: 'Conventions', type: 'Reference', status: 'stable' }),
        'kb/domain/index.md': '# Domain\n',
        'kb/domain/order.md': md({ title: 'Order', type: 'Domain Concept', status: 'draft' }),
        'kb/domain/model/fill.md': md({ title: 'Fill', type: 'Domain Concept', status: 'stable' }),
        'kb/domain-old/legacy.md': md({ title: 'Legacy', type: 'Specification', status: 'deprecated' }),
        'wiki-src/index.md': '# Wiki\n',
        'wiki-src/log.md': '# Log\n',
        'wiki-src/quickstart.md': md({ title: 'Quickstart' }),
        'wiki-src/shop-api/command-processing.md': md({ title: 'Command Intake', status: 'draft' }),
        'wiki-src/shop-api/notifications.md': md({ title: 'Notifications' }),
      });
      return new KbService(path.join(ws.root, 'kb'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
    }

    it('getScopeStats counts the documents of an additional root', async () => {
      const kb = scopedBases();
      await kb.scan();
      // AC-2: only openwiki's documents, index.md and log.md left out
      expect(kb.getScopeStats({ base: 'openwiki' })).toEqual({
        documents: 3,
        byType: { Untyped: 3 },
        byStatus: { draft: 1, none: 2 },
        byFolder: { 'shop-api': 2, root: 1 },
      });
      // the main base does not count openwiki's documents
      expect(kb.getScopeStats({ base: 'kb' })).toEqual({
        documents: 4,
        byType: { Reference: 1, 'Domain Concept': 2, Specification: 1 },
        byStatus: { stable: 2, draft: 1, deprecated: 1 },
        byFolder: { root: 1, domain: 2, 'domain-old': 1 },
      });
      expect(kb.getScopeStats({ base: 'nope' })).toBeNull();
    });

    it('getScopeStats of a folder includes its subfolders and not a same-prefix sibling', async () => {
      const kb = scopedBases();
      await kb.scan();
      // AC-3: domain includes domain/model, not domain-old
      expect(kb.getScopeStats({ base: 'kb', folder: 'domain' })).toEqual({
        documents: 2,
        byType: { 'Domain Concept': 2 },
        byStatus: { draft: 1, stable: 1 },
        byFolder: { root: 1, model: 1 },
      });
      // the root entries hold only the base's own files
      expect(kb.getScopeStats({ base: 'kb', folder: 'root' })?.documents).toBe(1);
      expect(kb.getScopeStats({ base: 'openwiki', folder: 'openwiki' })?.documents).toBe(1);
      expect(kb.getScopeStats({ base: 'openwiki', folder: 'openwiki/shop-api' })?.byFolder).toEqual({ root: 2 });
      // a folder of another base, or one that does not exist, is unknown
      expect(kb.getScopeStats({ base: 'kb', folder: 'openwiki/shop-api' })).toBeNull();
      expect(kb.getScopeStats({ base: 'kb', folder: 'nope' })).toBeNull();
    });
  });

  describe('front matter (DC-0015)', () => {
    const ran = globalThis as unknown as { __ran?: boolean };
    const script = (language: string) => `---${language}\n{ title: (globalThis.__ran = true) }\n---\n# Bad\n`;
    async function scanned(files: Record<string, string>) {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        ws = createStoryboardWorkspace();
        ws.write({ 'knowledge-base/a.md': md({ title: 'First' }), 'knowledge-base/z.md': md({ title: 'Last' }), ...files });
        const kb = new KbService(path.join(ws.root, 'knowledge-base'));
        const runs = [];
        for (let i = 0; i < 2; i++) {
          await kb.scan();
          runs.push(['a.md', 'bad.md', 'sub/bad.md', 'z.md'].flatMap((p) => kb.getDocument(p)?.title ?? []));
        }
        return { runs, warnings: warn.mock.calls.map(([m]) => String(m)) };
      } finally {
        warn.mockRestore();
      }
    }

    it.each(['js', 'javascript', 'JS', ' js'])('never runs code from front matter: "%s"', async (language) => {
      delete ran.__ran;
      const { runs } = await scanned({ 'knowledge-base/bad.md': script(language) });
      expect(ran.__ran).toBeUndefined();
      expect(runs).toEqual([['First', 'Last'], ['First', 'Last']]);
    });

    it('leaves the file out, returns the others and names it', async () => {
      const { runs, warnings } = await scanned({ 'knowledge-base/sub/bad.md': '---json\n{ "title": "Bad" }\n---\n' });
      expect(runs[0]).toEqual(['First', 'Last']);
      const file = path.join(ws.root, 'knowledge-base', 'sub', 'bad.md');
      expect(warnings[0]).toBe(`[kb] left out ${file}: front matter language "json" is not supported, only YAML`);
      expect(warnings).toHaveLength(2); // one per scan
    });

    it('leaves invalid YAML out on every scan', async () => {
      const { runs, warnings } = await scanned({ 'knowledge-base/bad.md': '---\ntitle: [unclosed\n---\n# Bad\n' });
      expect(runs).toEqual([['First', 'Last'], ['First', 'Last']]);
      expect(warnings[0]).toMatch(/^\[kb\] left out .*bad\.md: /);
      expect(warnings[0]).not.toContain('\n');
    });
  });
});
