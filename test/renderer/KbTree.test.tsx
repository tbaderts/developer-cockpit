// @vitest-environment jsdom
// The knowledge base tree switches between folder browsing and type browsing, as kb-explorer does.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { KbTree } from '../../src/renderer/views/knowledge-base/KbTree';
import { useKnowledgeBaseStore } from '../../src/renderer/stores/knowledgeBase';
import type { KbBase, KbCategory, KbTypeGroup } from '../../src/shared/types/kb';

const categories: KbCategory[] = [
  { id: 'domain', name: 'domain', path: '/kb/domain', documentCount: 1, subcategories: [] },
];

const entry = (relativePath: string, label: string, status?: string) => ({
  path: `/kb/${relativePath}`, relativePath, label, ...(status ? { status } : {}),
});

const typeGroups: KbTypeGroup[] = [
  {
    type: 'Capability', count: 2, subgroups: [
      { label: 'implemented', documents: [entry('capabilities/capture.md', 'Cart Checkout')] },
      { label: 'planned', documents: [entry('capabilities/quotes.md', 'Quotes')] },
    ],
  },
  {
    type: 'Domain Concept', count: 2, subgroups: [
      { label: 'Domain Concept', documents: [entry('domain/order.md', 'Order'), entry('archive/old.md', 'Old Order', 'deprecated')] },
    ],
  },
];

let getTypeGroups: ReturnType<typeof vi.fn>;

beforeEach(() => {
  useKnowledgeBaseStore.setState({ treeView: 'folders', typeGroups: [] });
  getTypeGroups = vi.fn(async () => typeGroups);
  (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
    kb: { getDocuments: vi.fn(async () => []), getTypeGroups },
  };
});
afterEach(cleanup);

const toggle = (name: 'Folders' | 'Types') =>
  within(screen.getByRole('group', { name: 'Browse the knowledge base by' })).getByRole('button', { name });

describe('Knowledge base tree: folders or types', () => {
  it('shows folders by default, and types when switched', async () => {
    render(<KbTree categories={categories} onSelect={vi.fn()} />);
    expect(toggle('Folders').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('domain')).toBeTruthy();
    expect(getTypeGroups).not.toHaveBeenCalled();

    fireEvent.click(toggle('Types'));

    expect(toggle('Types').getAttribute('aria-pressed')).toBe('true');
    const capability = await screen.findByRole('button', { name: /Capability/ });
    expect(capability.textContent).toContain('2');
    // subgroups are labelled only when a type has more than one, or its own name would be repeated
    expect(screen.getByText('implemented')).toBeTruthy();
    expect(screen.getByText('planned')).toBeTruthy();
    expect(screen.queryAllByText('Domain Concept')).toHaveLength(1);
    expect(screen.queryByText('domain')).toBeNull();
  });

  it('opens a document from the type view and marks deprecated ones', async () => {
    const onSelect = vi.fn();
    useKnowledgeBaseStore.setState({ treeView: 'types' });
    render(<KbTree categories={categories} onSelect={onSelect} />);

    fireEvent.click(await screen.findByText('Cart Checkout'));
    expect(onSelect).toHaveBeenCalledWith('/kb/capabilities/capture.md');
    expect(screen.getByText('Old Order').closest('button')!.textContent).toContain('deprecated');
  });

  it('collapses and expands a type', async () => {
    useKnowledgeBaseStore.setState({ treeView: 'types' });
    render(<KbTree categories={categories} onSelect={vi.fn()} />);
    const capability = await screen.findByRole('button', { name: /Capability/ });
    expect(capability.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(capability);

    expect(capability.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Cart Checkout')).toBeNull();
    expect(screen.getByText('Order')).toBeTruthy();
  });

  it('keeps the chosen view when the tree is shown again', async () => {
    const first = render(<KbTree categories={categories} onSelect={vi.fn()} />);
    fireEvent.click(toggle('Types'));
    await screen.findByText('Cart Checkout');
    first.unmount();

    render(<KbTree categories={categories} onSelect={vi.fn()} />);

    expect(toggle('Types').getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('Cart Checkout')).toBeTruthy();
  });

  it('says so when no document has a type yet', async () => {
    getTypeGroups.mockResolvedValue([]);
    useKnowledgeBaseStore.setState({ treeView: 'types' });
    render(<KbTree categories={categories} onSelect={vi.fn()} />);

    expect(await screen.findByText('No documents found')).toBeTruthy();
  });
});

describe('Knowledge base tree: one section per knowledge base (SPEC-0083)', () => {
  const cat = (id: string, name: string, documentCount: number, subcategories: KbCategory[] = []): KbCategory => ({
    id, name, path: `/x/${id}`, documentCount, subcategories,
  });
  const mainBase: KbBase = {
    name: 'shop-knowledge-base', available: true, documentCount: 3,
    categories: [cat('capabilities', 'capabilities', 1), cat('domain', 'domain', 1), cat('root', 'root', 1)],
  };
  const wikiBase: KbBase = {
    name: 'openwiki', available: true, documentCount: 2,
    categories: [cat('openwiki/shop-api', 'shop-api', 2)],
  };
  const flat = [...mainBase.categories, cat('openwiki', 'openwiki', 2, wikiBase.categories)];

  const section = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

  it('shows one expanded section per knowledge base (SPEC-0083)', () => {
    render(<KbTree categories={flat} bases={[mainBase, wikiBase]} onSelect={vi.fn()} />);

    const sections = screen.getAllByRole('button').filter((b) => b.hasAttribute('data-kb-base'));
    expect(sections.map((b) => b.getAttribute('data-kb-base'))).toEqual(['shop-knowledge-base', 'openwiki']);
    expect(sections.every((b) => b.getAttribute('aria-expanded') === 'true')).toBe(true);
    // each header shows its document count (AC-6)
    expect(section('shop-knowledge-base').textContent).toContain('3');
    expect(section('openwiki').textContent).toContain('2');

    const main = section('shop-knowledge-base').parentElement!;
    expect(within(main).getByText('domain')).toBeTruthy();
    expect(within(main).queryByText('shop-api')).toBeNull();
    const wiki = section('openwiki').parentElement!;
    expect(within(wiki).getByText('shop-api')).toBeTruthy();
    expect(within(wiki).queryByText('domain')).toBeNull();
    // openwiki is a section, not a folder inside the main knowledge base
    expect(screen.getAllByText('openwiki')).toHaveLength(1);
  });

  it('opens a document of an additional knowledge base (SPEC-0083)', async () => {
    const getDocuments = vi.fn(async (id: string) =>
      id === 'openwiki/shop-api'
        ? [{ path: '/wiki/shop-api/notifications.md', relativePath: 'openwiki/shop-api/notifications.md', title: 'Notifications', frontmatter: {} }]
        : [],
    );
    (window as unknown as { cockpit: { kb: Record<string, unknown> } }).cockpit.kb.getDocuments = getDocuments;
    const onSelect = vi.fn();
    render(<KbTree categories={flat} bases={[mainBase, wikiBase]} onSelect={onSelect} />);

    fireEvent.click(within(section('openwiki').parentElement!).getByText('shop-api'));
    fireEvent.click(await screen.findByText('Notifications'));

    expect(getDocuments).toHaveBeenCalledWith('openwiki/shop-api');
    expect(onSelect).toHaveBeenCalledWith('/wiki/shop-api/notifications.md');
  });

  it('collapses and expands a knowledge base section on its own (SPEC-0083)', () => {
    render(<KbTree categories={flat} bases={[mainBase, wikiBase]} onSelect={vi.fn()} />);

    fireEvent.click(section('openwiki'));
    expect(section('openwiki').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('shop-api')).toBeNull();
    expect(section('shop-knowledge-base').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('domain')).toBeTruthy();

    fireEvent.click(section('openwiki'));
    expect(section('openwiki').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('shop-api')).toBeTruthy();
  });

  it('shows an unavailable knowledge base disabled (SPEC-0083)', () => {
    const missing: KbBase = { name: 'openwiki', available: false, documentCount: 0, categories: [] };
    render(<KbTree categories={mainBase.categories} bases={[mainBase, missing]} onSelect={vi.fn()} />);

    const row = screen.getByText('openwiki').closest('[aria-disabled]')!;
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(row.tagName).not.toBe('BUTTON');
    expect(row.textContent).toContain('unavailable');
    expect(screen.queryByRole('button', { name: /^openwiki/ })).toBeNull();
  });

  it('keeps the plain folder tree with a single knowledge base (SPEC-0083)', () => {
    render(<KbTree categories={mainBase.categories} bases={[mainBase]} onSelect={vi.fn()} />);

    expect(screen.queryByText('shop-knowledge-base')).toBeNull();
    expect(screen.getByText('capabilities')).toBeTruthy();
    expect(screen.getByText('domain')).toBeTruthy();
  });
});
