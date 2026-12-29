import { create } from 'zustand';
import type { KbBase, KbDocument, KbCategory, KbSearchResult, KbTypeGroup } from '@shared/types/kb';

/** How the tree browses the knowledge base: by folder, or by OKF type as in the OKF explorer. */
export type KbTreeView = 'folders' | 'types';

interface KnowledgeBaseState {
  categories: KbCategory[];
  /** The folder tree split by knowledge base (SPEC-0083); loaded with the categories. */
  bases: KbBase[];
  documents: KbDocument[];
  selectedDocument: KbDocument | null;
  searchResults: KbSearchResult[];
  searchQuery: string;
  loading: boolean;
  /** Kept here so the choice survives leaving the Knowledge Base tab. */
  treeView: KbTreeView;
  typeGroups: KbTypeGroup[];

  loadCategories: () => Promise<void>;
  /** Re-reads what is on screen after a change on disk, without the loading state (it would lose the scroll position). */
  refresh: () => Promise<void>;
  loadDocuments: (category: string) => Promise<void>;
  setTreeView: (view: KbTreeView) => void;
  loadTypeGroups: () => Promise<void>;
  selectDocument: (path: string) => Promise<void>;
  search: (query: string) => Promise<void>;
  clearSearch: () => void;
}

export const useKnowledgeBaseStore = create<KnowledgeBaseState>((set, get) => ({
  categories: [],
  bases: [],
  documents: [],
  selectedDocument: null,
  searchResults: [],
  searchQuery: '',
  loading: false,
  treeView: 'folders',
  typeGroups: [],

  loadCategories: async () => {
    set({ loading: true });
    try {
      const categories = await window.cockpit.kb.getCategories();
      set({ categories });
      // Without the grouping the tree falls back to the plain folder tree.
      const bases = await window.cockpit.kb.getBases().catch(() => []);
      set({ bases, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  refresh: async () => {
    const { selectedDocument: open, searchQuery } = get();
    try {
      const [categories, bases, doc] = await Promise.all([
        window.cockpit.kb.getCategories(),
        window.cockpit.kb.getBases().catch(() => []),
        open ? window.cockpit.kb.getDocument(open.path) : null,
      ]);
      set({ categories, bases });
      // A deleted or moved document closes; one picked meanwhile stays.
      if (open && get().selectedDocument === open) set({ selectedDocument: doc ?? null });
    } catch {
      return; // keep what is shown
    }
    if (searchQuery.trim() && get().searchQuery === searchQuery) await get().search(searchQuery);
  },

  loadDocuments: async (category: string) => {
    set({ loading: true });
    try {
      const documents = await window.cockpit.kb.getDocuments(category);
      set({ documents, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  setTreeView: (treeView) => set({ treeView }),

  loadTypeGroups: async () => {
    try {
      set({ typeGroups: await window.cockpit.kb.getTypeGroups() });
    } catch {
      set({ typeGroups: [] });
    }
  },

  selectDocument: async (path: string) => {
    set({ loading: true });
    try {
      const doc = await window.cockpit.kb.getDocument(path);
      set({ selectedDocument: doc, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  search: async (query: string) => {
    set({ searchQuery: query });
    if (!query.trim()) {
      set({ searchResults: [] });
      return;
    }
    try {
      const searchResults = await window.cockpit.kb.search(query);
      set({ searchResults });
    } catch {
      set({ searchResults: [] });
    }
  },

  clearSearch: () => set({ searchQuery: '', searchResults: [] }),
}));
