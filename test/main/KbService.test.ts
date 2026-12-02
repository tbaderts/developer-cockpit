import { afterEach, describe, expect, it } from 'vitest';
import * as path from 'path';
import { KbService } from '../../src/main/services/KbService';
import * as fs from 'fs';
import { createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';
import { REPO_ROOT, hostHas } from '../fixtures/workspace';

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
    expect(kb.search('Request quote')).toEqual([]);
  });

  it.skipIf(!hostHas('oms-knowledge-base'))('categories are the top-level folders of the real knowledge base (SPEC-0061) (needs host knowledge base next to the cockpit)', async () => {
    const kbPath = path.join(REPO_ROOT, 'oms-knowledge-base');
    const kb = new KbService(kbPath);
    await kb.scan();
    const hasMarkdown = (dir: string): boolean =>
      fs.readdirSync(dir, { withFileTypes: true }).some((e) =>
        e.isDirectory() ? hasMarkdown(path.join(dir, e.name)) : e.name.endsWith('.md'));
    const folders = fs.readdirSync(kbPath, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== 'storyboards' && !e.name.startsWith('.') && hasMarkdown(path.join(kbPath, e.name)))
      .map((e) => e.name).sort();
    const categories = kb.getCategories().map((c) => c.name).filter((n) => n !== 'root').sort();
    expect(categories).toEqual(folders);
    expect(categories).toEqual(expect.arrayContaining(['architecture', 'capabilities', 'domain', 'framework', 'semantic-layer']));
  });

  it('scans additional roots under their own name, next to the main knowledge base', async () => {
    ws = createStoryboardWorkspace();
    ws.write({
      'knowledge-base/domain/order.md': md({ title: 'Order' }, '\n# Order\n'),
      'wiki-src/index.md': '# Index\n',
      'wiki-src/oms-core/command-processing.md': md({ title: 'Command Intake', type: 'system' }, '\n# Command Intake\nThe dispatcher routes every flibbertigibbet.\n'),
      'wiki-src/.claims/oms-core/command-processing.json': '{}',
    });
    const kb = new KbService(path.join(ws.root, 'knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
    await kb.scan();

    // the main knowledge base keeps its paths; the additional root is a top-level folder named after it
    expect(kb.getDocument('domain/order.md')?.title).toBe('Order');
    const wikiDoc = kb.getDocument('openwiki/oms-core/command-processing.md');
    expect(wikiDoc?.title).toBe('Command Intake');
    expect(wikiDoc?.path).toBe(path.join(ws.root, 'wiki-src', 'oms-core', 'command-processing.md'));
    expect(wikiDoc?.category).toBe('openwiki');

    const wiki = kb.getCategories().find((c) => c.id === 'openwiki');
    expect(wiki).toMatchObject({ name: 'openwiki', path: path.join(ws.root, 'wiki-src'), documentCount: 1 });
    expect(wiki?.subcategories.map((c) => [c.id, c.path])).toEqual([['openwiki/oms-core', path.join(ws.root, 'wiki-src', 'oms-core')]]);
    expect(kb.getDocuments('openwiki/oms-core').map((d) => d.title)).toEqual(['Command Intake']);

    // search and the type view cover it; dot-folders such as .claims are not scanned
    expect(kb.search('Command Intake').map((r) => r.document.relativePath)).toEqual(['openwiki/oms-core/command-processing.md']);
    expect(kb.getTypeGroups().map((g) => g.type)).toContain('system');
    expect(kb.getDocument('openwiki/.claims/oms-core/command-processing.json')).toBeUndefined();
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
      'knowledge-base/domain/concepts/order-lifecycle.md': md({ title: 'Order Lifecycle' }),
      'knowledge-base/capabilities/order-capture.md': md({ title: 'Order Capture' }),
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
    expect(kb.getDocuments('capabilities').map((d) => d.title)).toEqual(['Order Capture']);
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
      'knowledge-base/capabilities/capture.md': md({ type: 'Capability', title: 'Order Capture', maturity: 'implemented' }),
      'knowledge-base/capabilities/quotes.md': md({ type: 'Capability', title: 'Quotes', maturity: 'planned' }),
      'knowledge-base/capabilities/blotter.md': md({ type: 'Capability', title: 'Blotter', maturity: 'partial' }),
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
      ['implemented', ['Order Capture']], ['partial', ['Blotter']], ['planned', ['Quotes']],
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
        'oms-knowledge-base/index.md': '# KB\n',
        'oms-knowledge-base/okf-conventions.md': md({ title: 'Conventions' }),
        'oms-knowledge-base/domain/index.md': '# Domain\n',
        'oms-knowledge-base/domain/model/order.md': md({ title: 'Order' }),
        'oms-knowledge-base/capabilities/order-capture.md': md({ title: 'Order Capture' }),
        'wiki-src/index.md': '# Wiki\n',
        'wiki-src/quickstart.md': md({ title: 'Quickstart' }),
        'wiki-src/oms-core/command-processing.md': md({ title: 'Command Intake' }),
        'wiki-src/oms-core/outbox.md': md({ title: 'Outbox' }),
      });
      return new KbService(path.join(ws.root, 'oms-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
    }

    it('groups the folder tree by knowledge base, main root first (SPEC-0083)', async () => {
      const kb = twoBases();
      await kb.scan();
      const bases = kb.getBases();

      // AC-1: main base first, then the additional root, both available
      expect(bases.map((b) => [b.name, b.available])).toEqual([
        ['oms-knowledge-base', true],
        ['openwiki', true],
      ]);
      const [main, wiki] = bases;
      // the main base keeps its folders and its root folder; the additional root is not among them
      expect(main.categories.map((c) => c.id)).toEqual(['capabilities', 'domain', 'root']);
      // the additional root's own folder is removed: its sub-folders, then its root-level documents in `root`
      expect(wiki.categories.map((c) => [c.id, c.name, c.documentCount])).toEqual([
        ['openwiki/oms-core', 'oms-core', 2],
        ['openwiki', 'root', 1],
      ]);
      expect(wiki.categories[1].path).toBe(path.join(ws.root, 'wiki-src'));

      // AC-2: documents open under their unchanged paths, from the additional root's folder
      expect(kb.getDocuments('openwiki/oms-core').map((d) => d.relativePath)).toEqual([
        'openwiki/oms-core/command-processing.md',
        'openwiki/oms-core/outbox.md',
      ]);
      expect(kb.getDocuments('openwiki').map((d) => d.title)).toEqual(['Quickstart']);
      expect(kb.getDocument('openwiki/oms-core/outbox.md')?.path).toBe(path.join(ws.root, 'wiki-src', 'oms-core', 'outbox.md'));

      // AC-6: counts per base without navigation files, adding up to every scanned document
      expect(main.documentCount).toBe(3);
      expect(wiki.documentCount).toBe(3);
      const scanned = kb.getTypeGroups().reduce((n, g) => n + g.count, 0);
      expect(main.documentCount + wiki.documentCount).toBe(scanned);
    });

    it('lists a missing additional root as unavailable (SPEC-0083)', async () => {
      ws = createStoryboardWorkspace();
      ws.write({ 'oms-knowledge-base/domain/order.md': md({ title: 'Order' }) });
      const kb = new KbService(path.join(ws.root, 'oms-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'nope') }]);
      await kb.scan();
      const bases = kb.getBases();
      expect(bases[0]).toMatchObject({ name: 'oms-knowledge-base', available: true, documentCount: 1 });
      expect(bases[1]).toEqual({ name: 'openwiki', available: false, documentCount: 0, categories: [] });
    });

    it('an additional root without documents is available but empty (SPEC-0083 review)', async () => {
      ws = createStoryboardWorkspace();
      ws.write({ 'oms-knowledge-base/domain/order.md': md({ title: 'Order' }), 'wiki-src/notes.txt': 'not markdown\n' });
      const kb = new KbService(path.join(ws.root, 'oms-knowledge-base'), [{ name: 'openwiki', path: path.join(ws.root, 'wiki-src') }]);
      await kb.scan();
      expect(kb.getBases()[1]).toEqual({ name: 'openwiki', available: true, documentCount: 0, categories: [] });
    });

    it("a single knowledge base is one base with today's categories (SPEC-0083)", async () => {
      ws = createStoryboardWorkspace();
      ws.write({
        'oms-knowledge-base/okf-conventions.md': md({ title: 'Conventions' }),
        'oms-knowledge-base/domain/model/order.md': md({ title: 'Order' }),
      });
      const kb = new KbService(path.join(ws.root, 'oms-knowledge-base'));
      await kb.scan();
      const bases = kb.getBases();
      expect(bases).toHaveLength(1);
      expect(bases[0]).toMatchObject({ name: 'oms-knowledge-base', available: true, documentCount: 2 });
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
        'wiki-src/oms-core/command-processing.md': md({ title: 'Command Intake', status: 'draft' }),
        'wiki-src/oms-core/outbox.md': md({ title: 'Outbox' }),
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
        byFolder: { 'oms-core': 2, root: 1 },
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
      expect(kb.getScopeStats({ base: 'openwiki', folder: 'openwiki/oms-core' })?.byFolder).toEqual({ root: 2 });
      // a folder of another base, or one that does not exist, is unknown
      expect(kb.getScopeStats({ base: 'kb', folder: 'openwiki/oms-core' })).toBeNull();
      expect(kb.getScopeStats({ base: 'kb', folder: 'nope' })).toBeNull();
    });
  });
});
