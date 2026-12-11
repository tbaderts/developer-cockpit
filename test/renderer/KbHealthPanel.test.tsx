// @vitest-environment jsdom
// KbHealthPanel.test.tsx - The knowledge base health panel: statistics, findings and the index fix
// (SPEC-0064, AC-6 and AC-7).
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KbHealthPanel } from '../../src/renderer/views/knowledge-base/KbHealthPanel';
import type { KbBase, KbHealthReport, KbIndexFixResult, KbScope, KbScopeStats } from '../../src/shared/types/kb';

const REPORT: KbHealthReport = {
  concepts: 12,
  errors: [
    { file: 'domain/index.md', rule: 'OKF-INDEX', message: 'does not link concept order.md' },
    { file: 'domain/index.md', rule: 'OKF-INDEX', message: 'does not link concept fill.md' },
  ],
  warnings: [
    { file: 'domain/order.md', rule: 'SHOP-DRIFT', message: 'source shop-api/Order.java changed on 2026-12-01' },
    { file: 'ui/old.md', rule: 'SHOP-AGE', message: 'not updated for more than 180 days' },
    { file: 'ui/other.md', rule: 'SHOP-AGE', message: 'not updated for more than 180 days' },
  ],
  stats: {
    documents: 12,
    byType: { Requirement: 7, Specification: 5 },
    byStatus: { draft: 9, stable: 3 },
    byFolder: { capabilities: 7, domain: 3, ui: 2 },
    requirements: { total: 7, byImplementation: { implemented: 5, partial: 2 }, byPriority: { must: 4, should: 3 } },
    reviewAge: { reviewAfterDays: 180, current: 10, due: 2, unknown: 0 },
    drift: 'checked',
  },
};

const CLEAN: KbHealthReport = { ...REPORT, errors: [], warnings: [] };

const PREVIEW: KbIndexFixResult = {
  applied: false,
  changes: [{ index: 'domain/index.md', created: false, documents: ['- [Fill](fill.md) — A fill.', '- [Order](order.md) — An order.'], sections: [] }],
};

const folder = (id: string, name: string, subcategories: KbBase['categories'] = []) => ({ id, name, path: `/kb/${id}`, documentCount: 1, subcategories });
const BASES: KbBase[] = [
  {
    name: 'kb', available: true, documentCount: 12,
    categories: [folder('capabilities', 'capabilities'), folder('domain', 'domain', [folder('domain/model', 'model')]), folder('ui', 'ui'), folder('root', 'root')],
  },
  { name: 'openwiki', available: true, documentCount: 3, categories: [folder('openwiki/shop-api', 'shop-api'), folder('openwiki', 'root')] },
];

/** Scope stats by `base` or `base|folder`; the whole main base matches the checker's report. */
const SCOPE_STATS: Record<string, KbScopeStats> = {
  kb: { documents: 12, byType: { Requirement: 7, Specification: 5 }, byStatus: { draft: 9, stable: 3 }, byFolder: { capabilities: 7, domain: 3, ui: 2 } },
  'kb|domain': { documents: 3, byType: { 'Domain Concept': 3 }, byStatus: { draft: 3 }, byFolder: { root: 2, model: 1 } },
  'kb|domain/model': { documents: 1, byType: { 'Domain Concept': 1 }, byStatus: { draft: 1 }, byFolder: { root: 1 } },
  openwiki: { documents: 3, byType: { Untyped: 3 }, byStatus: { none: 3 }, byFolder: { 'shop-api': 2, root: 1 } },
};

let health: ReturnType<typeof vi.fn>;
let fixIndexes: ReturnType<typeof vi.fn>;
let getBases: ReturnType<typeof vi.fn>;
let getScopeStats: ReturnType<typeof vi.fn>;

beforeEach(() => {
  health = vi.fn(async () => REPORT);
  fixIndexes = vi.fn(async (apply: boolean) => (apply ? { ...PREVIEW, applied: true } : PREVIEW));
  getBases = vi.fn(async () => BASES);
  getScopeStats = vi.fn(async (scope: KbScope) => {
    const stats = SCOPE_STATS[scope.folder ? `${scope.base}|${scope.folder}` : scope.base];
    return stats ? { ok: true, stats } : { ok: false, message: 'Unknown knowledge base or folder' };
  });
  (window as unknown as { cockpit: unknown }).cockpit = { kb: { health, fixIndexes, getBases, getScopeStats, getCategories: vi.fn(async () => []) } };
});

afterEach(() => {
  cleanup();
  delete (window as unknown as { cockpit?: unknown }).cockpit;
});

function renderPanel() {
  const onOpenDocument = vi.fn();
  const onIndexesFixed = vi.fn();
  render(<KbHealthPanel onOpenDocument={onOpenDocument} onIndexesFixed={onIndexesFixed} />);
  return { onOpenDocument, onIndexesFixed };
}

describe('KbHealthPanel (SPEC-0064)', () => {
  it('shows stats and findings grouped by rule, errors first', async () => {
    renderPanel();
    const summary = await screen.findByRole('region', { name: 'Summary' });
    // Documents come from the scope statistics, which load after the report (DC-0001).
    expect(await within(summary).findByText('12')).toBeTruthy();
    expect(within(summary).getByText('Errors').parentElement?.textContent).toContain('2');
    expect(within(summary).getByText('Warnings').parentElement?.textContent).toContain('3');

    const byType = screen.getByRole('table', { name: 'By type' });
    expect(within(byType).getByText('Requirement').closest('tr')?.textContent).toContain('7');
    expect(screen.getByRole('table', { name: 'By status' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'By folder' })).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Requirements by implementation' })).getByText('partial')).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Requirements by priority' })).getByText('must')).toBeTruthy();
    expect(screen.getByText(/Due for review \(older than 180 days\)/).closest('tr')?.textContent).toContain('2');

    const groups = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(groups).toEqual(['OKF-INDEX (2)', 'SHOP-AGE (2)', 'SHOP-DRIFT (1)']);
  });

  it('opens the document of a finding', async () => {
    const { onOpenDocument } = renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /domain\/order\.md/ }));
    expect(onOpenDocument).toHaveBeenCalledWith('domain/order.md');
  });

  it('shows the loading state, then the report; and an error when the check fails', async () => {
    let finish: (r: KbHealthReport) => void = () => undefined;
    health.mockImplementationOnce(() => new Promise<KbHealthReport>((r) => { finish = r; }));
    renderPanel();
    expect(screen.getByRole('status').textContent).toMatch(/Checking/);
    finish(CLEAN);
    expect(await screen.findByText(/No errors or warnings/)).toBeTruthy();

    health.mockRejectedValueOnce(new Error('The knowledge base checker was not found'));
    fireEvent.click(screen.getByRole('button', { name: 'Re-check' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/checker was not found/);
  });

  it('fix indexes previews, applies on confirm and refreshes', async () => {
    const { onIndexesFixed } = renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Fix indexes' }));

    const preview = await screen.findByRole('region', { name: 'Planned index changes' });
    expect(fixIndexes).toHaveBeenCalledTimes(1);
    expect(fixIndexes).toHaveBeenLastCalledWith(false);
    expect(within(preview).getByText('domain/index.md')).toBeTruthy();
    expect(within(preview).getByText('- [Order](order.md) — An order.')).toBeTruthy();

    health.mockResolvedValueOnce(CLEAN);
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(fixIndexes).toHaveBeenLastCalledWith(true));
    await waitFor(() => expect(onIndexesFixed).toHaveBeenCalled());
    expect(health).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/Added 2 entries/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Planned index changes' })).toBeNull();
  });

  it('cancel writes nothing', async () => {
    const { onIndexesFixed } = renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Fix indexes' }));
    const preview = await screen.findByRole('region', { name: 'Planned index changes' });
    fireEvent.click(within(preview).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Planned index changes' })).toBeNull();
    expect(fixIndexes).toHaveBeenCalledTimes(1);
    expect(fixIndexes).not.toHaveBeenCalledWith(true);
    expect(onIndexesFixed).not.toHaveBeenCalled();
  });

  it('says so when no index needs a change', async () => {
    fixIndexes.mockResolvedValueOnce({ applied: false, changes: [] });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Fix indexes' }));
    expect(await screen.findByText(/No index changes needed/)).toBeTruthy();
  });
});

describe('Knowledge Base view health toggle (SPEC-0064)', () => {
  it('opens the health panel, and a finding opens its document in the explorer', async () => {
    const { KnowledgeBaseView } = await import('../../src/renderer/views/knowledge-base/KnowledgeBaseView');
    const getDocument = vi.fn(async (path: string) => ({
      path: `/kb/${path}`, relativePath: path, title: 'Order', category: 'domain', folder: 'domain',
      content: 'An order to buy or sell.\n', frontmatter: { type: 'Domain Concept', status: 'draft' }, lastModified: 0,
    }));
    Object.assign((window as unknown as { cockpit: { kb: object } }).cockpit.kb, { getDocument });
    render(<KnowledgeBaseView />);

    fireEvent.click(screen.getByRole('button', { name: 'Health' }));
    fireEvent.click(await screen.findByRole('button', { name: /domain\/order\.md/ }));

    await waitFor(() => expect(getDocument).toHaveBeenCalledWith('domain/order.md'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Order' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Summary' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Document metadata' })).toBeTruthy();
  });
});

describe('KbHealthPanel review fixes (SPEC-0064)', () => {
  it('says so when the applied changes differ from the preview', async () => {
    fixIndexes.mockImplementation(async (apply: boolean) => (apply
      ? { applied: true, changes: [{ ...PREVIEW.changes[0], documents: [PREVIEW.changes[0].documents[0]] }] }
      : PREVIEW));
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Fix indexes' }));
    fireEvent.click(within(await screen.findByRole('region', { name: 'Planned index changes' })).getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(/Added 1 entry .*differs from the planned changes/)).toBeTruthy();
  });

  it('a finding without a document keeps the panel and says why', async () => {
    const onOpenDocument = vi.fn(async () => false);
    render(<KbHealthPanel onOpenDocument={onOpenDocument} onIndexesFixed={vi.fn()} />);
    fireEvent.click((await screen.findAllByRole('button', { name: /domain\/index\.md/ }))[0]);
    expect(await screen.findByText(/domain\/index\.md is not a document in the explorer/)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Summary' })).toBeTruthy();
  });
});

describe('Knowledge Base view and the health panel (SPEC-0064 review)', () => {
  const ORDER = {
    path: '/kb/domain/order.md', relativePath: 'domain/order.md', title: 'Order', category: 'domain', folder: 'domain',
    content: 'An order.\n', frontmatter: { status: 'draft' }, lastModified: 0,
  };

  it('picking a document in the tree closes the health panel and shows it', async () => {
    const { KnowledgeBaseView } = await import('../../src/renderer/views/knowledge-base/KnowledgeBaseView');
    Object.assign((window as unknown as { cockpit: { kb: object } }).cockpit.kb, {
      getCategories: vi.fn(async () => [{ id: 'domain', name: 'domain', path: '/kb/domain', documentCount: 1, subcategories: [] }]),
      getDocuments: vi.fn(async () => [ORDER]),
      getDocument: vi.fn(async () => ORDER),
    });
    render(<KnowledgeBaseView />);
    fireEvent.click(screen.getByRole('button', { name: 'Health' }));
    await screen.findByRole('region', { name: 'Summary' });

    // The tree comes first in the page; the health statistics list the folder too.
    fireEvent.click((await screen.findAllByText('domain'))[0]);
    fireEvent.click(await screen.findByText('Order'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Order' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Summary' })).toBeNull();
  });

  it('applying the index fix reloads the document tree (review)', async () => {
    const { KnowledgeBaseView } = await import('../../src/renderer/views/knowledge-base/KnowledgeBaseView');
    const getCategories = vi.fn(async () => []);
    Object.assign((window as unknown as { cockpit: { kb: object } }).cockpit.kb, { getCategories });
    render(<KnowledgeBaseView />);
    await waitFor(() => expect(getCategories).toHaveBeenCalled());
    const before = getCategories.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Health' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fix indexes' }));
    fireEvent.click(within(await screen.findByRole('region', { name: 'Planned index changes' })).getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(fixIndexes).toHaveBeenLastCalledWith(true));
    await waitFor(() => expect(getCategories.mock.calls.length).toBeGreaterThan(before));
  });

  it('a finding for a file the explorer does not have keeps the panel open', async () => {
    const { KnowledgeBaseView } = await import('../../src/renderer/views/knowledge-base/KnowledgeBaseView');
    const getDocument = vi.fn(async () => undefined);
    Object.assign((window as unknown as { cockpit: { kb: object } }).cockpit.kb, { getDocument });
    render(<KnowledgeBaseView />);
    fireEvent.click(screen.getByRole('button', { name: 'Health' }));
    fireEvent.click((await screen.findAllByRole('button', { name: /domain\/index\.md/ }))[0]);
    expect(await screen.findByText(/is not a document in the explorer/)).toBeTruthy();
    expect(getDocument).toHaveBeenCalledWith('domain/index.md');
    expect(screen.getByRole('region', { name: 'Summary' })).toBeTruthy();
  });
});

describe('KbHealthPanel scope (DC-0001)', () => {
  const scopeSelect = async () => (await screen.findByRole('combobox', { name: 'Scope' })) as HTMLSelectElement;
  const option = (select: HTMLSelectElement, label: string) => {
    const o = [...select.options].find((x) => x.textContent === label);
    if (!o) throw new Error(`no option ${label}`);
    return o.value;
  };
  const choose = async (label: string) => {
    const select = await scopeSelect();
    await waitFor(() => option(select, label));
    fireEvent.change(select, { target: { value: option(select, label) } });
  };

  it('lists each knowledge base and its nested folders in the scope selector', async () => {
    renderPanel();
    const select = await scopeSelect();
    await waitFor(() => expect(select.options.length).toBeGreaterThan(2));
    // AC-1: both bases, nested folders, the main base selected as a whole
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'kb (all)', '— capabilities', '— domain', '— domain/model', '— ui', '— root',
      'openwiki (all)', '— shop-api', '— root',
    ]);
    expect(select.value).toBe(option(select, 'kb (all)'));
    expect(getScopeStats).toHaveBeenLastCalledWith({ base: 'kb' });
  });

  it('requirement and review-age stats show only for the whole main base', async () => {
    renderPanel();
    // AC-4
    expect(await screen.findByRole('table', { name: 'Requirements by implementation' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Review age' })).toBeTruthy();
    await choose('— domain');
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Requirements by implementation' })).toBeNull());
    expect(screen.queryByRole('table', { name: 'Requirements by priority' })).toBeNull();
    expect(screen.queryByRole('table', { name: 'Review age' })).toBeNull();
    await choose('openwiki (all)');
    await waitFor(() => expect(getScopeStats).toHaveBeenLastCalledWith({ base: 'openwiki' }));
    expect(screen.queryByRole('table', { name: 'Requirements by implementation' })).toBeNull();
  });

  it('a folder scope lists only its findings and counts', async () => {
    // a subfolder finding, a same-prefix sibling and a root-level file, next to the report's own
    health.mockResolvedValue({
      ...REPORT,
      errors: [...REPORT.errors, { file: 'okf-conventions.md', rule: 'OKF-VOCAB', message: 'no vocabulary' }],
      warnings: [
        ...REPORT.warnings,
        { file: 'domain/model/fill.md', rule: 'SHOP-DRIFT', message: 'source changed' },
        { file: 'domain-old/legacy.md', rule: 'SHOP-DRIFT', message: 'source changed' },
      ],
    });
    renderPanel();
    await screen.findByRole('heading', { level: 4, name: 'SHOP-AGE (2)' });
    await choose('— domain');
    // AC-3: stats of the folder, findings under domain/ (subfolders included) only, counts filtered
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Domain Concept')).toBeTruthy());
    expect(getScopeStats).toHaveBeenLastCalledWith({ base: 'kb', folder: 'domain' });
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByText('Documents').parentElement?.textContent).toContain('3');
    expect(within(summary).getByText('Errors').parentElement?.textContent).toContain('2');
    expect(within(summary).getByText('Warnings').parentElement?.textContent).toContain('2');
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['OKF-INDEX (2)', 'SHOP-DRIFT (2)']);
    expect(screen.getByRole('button', { name: /domain\/model\/fill\.md/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /ui\/old\.md/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /domain-old\/legacy\.md/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /okf-conventions\.md/ })).toBeNull();

    // the root entry holds only the base's own files
    await choose('— root');
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['OKF-VOCAB (1)']));
  });

  it("a slow answer for an earlier scope does not replace the current scope's stats", async () => {
    let finishDomain: (r: unknown) => void = () => undefined;
    const fast = getScopeStats.getMockImplementation()!;
    getScopeStats.mockImplementation((scope: KbScope) =>
      scope.folder === 'domain' ? new Promise((r) => { finishDomain = r; }) : fast(scope));
    renderPanel();
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Requirement')).toBeTruthy());
    await choose('— domain');
    // the earlier scope's stats are not shown next to the new scope's findings
    await waitFor(() => expect(screen.queryByRole('table', { name: 'By type' })).toBeNull());
    await choose('openwiki (all)');
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Untyped')).toBeTruthy());
    finishDomain({ ok: true, stats: SCOPE_STATS['kb|domain'] });
    await new Promise((r) => setTimeout(r, 20));
    expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Untyped')).toBeTruthy();
    expect(screen.queryByText('Domain Concept')).toBeNull();
  });

  it('an additional base shows its stats and says it is not checked', async () => {
    renderPanel();
    await screen.findByRole('heading', { level: 4, name: 'SHOP-AGE (2)' });
    await choose('openwiki (all)');
    // AC-5
    expect(await screen.findByText(/The checker only checks the main knowledge base \(kb\)/)).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Untyped')).toBeTruthy());
    expect(screen.queryAllByRole('heading', { level: 4 })).toEqual([]);
    expect(screen.queryByText(/No errors or warnings/)).toBeNull();
  });

  it('falls back to the whole base when the selected folder disappears', async () => {
    renderPanel();
    await choose('— domain/model');
    await waitFor(() => expect(getScopeStats).toHaveBeenLastCalledWith({ base: 'kb', folder: 'domain/model' }));
    // AC-8: the folder is gone at the next check
    getBases.mockResolvedValue([{ ...BASES[0], categories: [folder('domain', 'domain'), folder('root', 'root')] }, BASES[1]]);
    fireEvent.click(screen.getByRole('button', { name: 'Re-check' }));
    await waitFor(() => expect(getScopeStats).toHaveBeenLastCalledWith({ base: 'kb' }));
    const select = await scopeSelect();
    expect(select.value).toBe(option(select, 'kb (all)'));
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'By type' })).getByText('Requirement')).toBeTruthy());
  });

  it('shows the checker error and still the scope stats', async () => {
    health.mockRejectedValue(new Error('The knowledge base checker returned no report (exit 1)'));
    renderPanel();
    // AC-9
    expect((await screen.findByRole('alert')).textContent).toMatch(/returned no report/);
    expect(await screen.findByRole('table', { name: 'By type' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Summary' })).getByText('Documents').parentElement?.textContent).toContain('12');
  });
});

describe('KbHealthPanel rule help and long groups (DC-0001)', () => {
  it("shows the checker's rule help, and nothing without it", async () => {
    health.mockResolvedValueOnce({
      ...REPORT,
      rules: { 'SHOP-DRIFT': { description: 'A cited source changed after the document.', fix: 'Review the document, then update its `updated` date.' } },
    });
    renderPanel();
    // AC-6
    expect(await screen.findByText('A cited source changed after the document.')).toBeTruthy();
    expect(screen.getByText(/How to fix:/).textContent).toContain('Review the document, then update its `updated` date.');
    cleanup();
    renderPanel();
    await screen.findByRole('heading', { level: 4, name: 'SHOP-DRIFT (1)' });
    expect(screen.queryByText(/How to fix:/)).toBeNull();
  });

  it('collapses a rule group with more than 10 findings', async () => {
    const many = (rule: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({ file: `domain/${rule.toLowerCase()}-${i}.md`, rule, message: 'check it' }));
    health.mockResolvedValueOnce({ ...REPORT, errors: [], warnings: [...many('SHOP-AGE', 11), ...many('SHOP-DRIFT', 10)] });
    renderPanel();
    // AC-7: 11 findings collapsed behind the header, 10 expanded
    const age = await screen.findByRole('button', { name: 'SHOP-AGE (11)' });
    expect(age.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: /shop-age-0\.md/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'SHOP-DRIFT (10)' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('button', { name: /shop-drift-\d+\.md/ })).toHaveLength(10);
    fireEvent.click(age);
    expect(age.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('button', { name: /shop-age-\d+\.md/ })).toHaveLength(11);
  });
});
