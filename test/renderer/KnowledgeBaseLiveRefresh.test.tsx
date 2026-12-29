// @vitest-environment jsdom
// The Knowledge Base view follows kb:changed: the tree, an open folder and the open document.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { eventBus } from '../../src/renderer/lib/event-bus';
import { useKnowledgeBaseStore } from '../../src/renderer/stores/knowledgeBase';
import { KnowledgeBaseView } from '../../src/renderer/views/knowledge-base/KnowledgeBaseView';
import type { KbDocument } from '../../src/shared/types/kb';

vi.mock('../../src/renderer/views/knowledge-base/DocumentViewer', () => ({
  DocumentViewer: ({ document }: { document: KbDocument }) => <p data-testid="open">{document.content}</p>,
}));
vi.mock('../../src/renderer/views/knowledge-base/KbChatPanel', () => ({ KbChatPanel: () => null }));
vi.mock('../../src/renderer/views/knowledge-base/KbHealthPanel', () => ({ KbHealthPanel: () => null }));

const doc = (name: string, content: string): KbDocument => ({
  path: `/kb/domain/${name}.md`, relativePath: `domain/${name}.md`, title: name, category: 'domain', folder: 'domain',
  content, frontmatter: {}, lastModified: 0,
});

let docs: KbDocument[];
const changed = () => eventBus.emitForTest({ type: 'kb:changed', timestamp: Date.now(), payload: {} });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  docs = [doc('Order', 'old text')];
  useKnowledgeBaseStore.setState(useKnowledgeBaseStore.getInitialState(), true);
  Object.assign(window, {
    cockpit: {
      kb: {
        getCategories: async () => [{ id: 'domain', name: 'domain', path: '/kb/domain', documentCount: docs.length, subcategories: [] }],
        getBases: async () => [],
        getDocuments: async () => docs,
        getDocument: async (p: string) => docs.find((d) => d.path === p),
        search: async () => [],
      },
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openOrder() {
  render(<KnowledgeBaseView />);
  fireEvent.click(await screen.findByText('domain'));
  fireEvent.click(await screen.findByText('Order'));
  expect((await screen.findByTestId('open')).textContent).toBe('old text');
}

describe('Knowledge Base view live refresh', () => {
  it('shows a new document in an open folder and the new text of the open document', async () => {
    await openOrder();
    docs = [doc('Order', 'new text'), doc('Fill', 'fill')];
    changed();
    expect(await screen.findByText('Fill')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('open').textContent).toBe('new text'));
  });

  it('closes a deleted document', async () => {
    await openOrder();
    docs = [doc('Fill', 'fill')];
    changed();
    expect(await screen.findByText('Select a document to view')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Order')).toBeNull());
  });

  it('re-reads the open document when the view opens again', async () => {
    await openOrder();
    cleanup();
    docs = [doc('Order', 'new text')];
    render(<KnowledgeBaseView />);
    await waitFor(() => expect(screen.getByTestId('open').textContent).toBe('new text'));
  });
});
