import * as fs from 'fs';
import * as path from 'path';
import Fuse from 'fuse.js';
import type { KbBase, KbDocument, KbCategory, KbRoot, KbScope, KbScopeStats, KbSearchResult, KbTreeEntry, KbTypeGroup } from '../../shared/types/kb';
import { parseMarkdown, warnLeftOut } from './markdown';

export class KbService {
  private documents: KbDocument[] = [];
  private fuse: Fuse<KbDocument> | null = null;
  /** Roots whose folder was missing at the last scan (main root included). */
  private missingRoots = new Set<string>();

  /**
   * @param kbPath the main knowledge base; its documents are addressed relative to it
   * @param additionalRoots more Markdown folders, each listed as a top-level folder `<name>/` (an
   *   additional root's documents are `<name>/<path>`, as the knowledge server names them)
   */
  constructor(private kbPath: string, private additionalRoots: readonly KbRoot[] = []) {}

  /** What this service scans, for callers that rebuild it on a config change. */
  get searchPath(): string {
    return [this.kbPath, ...this.additionalRoots.map((r) => `${r.name}=${r.path}`)].join(';');
  }

  async scan(): Promise<void> {
    // Built aside and swapped in when complete, so overlapping scans never mix their documents.
    const documents: KbDocument[] = [];
    this.missingRoots = new Set(
      [this.kbPath, ...this.additionalRoots.map((r) => r.path)].filter((p) => !fs.existsSync(p)),
    );
    await this.scanDirectory(this.kbPath, '', documents);
    for (const root of this.additionalRoots) {
      await this.scanDirectory(root.path, root.name, documents);
    }
    this.documents = documents;
    this.fuse = new Fuse(this.documents, {
      keys: [
        { name: 'title', weight: 2 },
        { name: 'content', weight: 1 },
        { name: 'category', weight: 1.5 },
      ],
      includeScore: true,
      includeMatches: true,
      threshold: 0.4,
      minMatchCharLength: 2,
    });
  }

  private async scanDirectory(dirPath: string, relativeTo: string, documents: KbDocument[]): Promise<void> {
    if (!fs.existsSync(dirPath)) return;

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      const relPath = relativeTo ? `${relativeTo}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        // storyboards/ at the bundle root is outside the OKF bundle and has its own view (SPEC-0014).
        const isStoryboards = relPath === 'storyboards';
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && !isStoryboards) {
          await this.scanDirectory(fullPath, relPath, documents);
        }
      } else if (entry.name.endsWith('.md') || entry.name.endsWith('.mdx')) {
        try {
          const raw = fs.readFileSync(fullPath, 'utf-8');
          const { data: frontmatter, content } = parseMarkdown(raw);
          const stat = fs.statSync(fullPath);
          const category = relativeTo.split('/')[0] || 'root';
          const folder = relativeTo || 'root';
          const title = (frontmatter.title as string) || this.titleFromFilename(entry.name);

          documents.push({
            path: fullPath,
            relativePath: relPath,
            title,
            category,
            folder,
            content,
            frontmatter,
            lastModified: stat.mtimeMs,
          });
        } catch (err) {
          warnLeftOut('kb', fullPath, err);
        }
      }
    }
  }

  private titleFromFilename(filename: string): string {
    return filename
      .replace(/\.(md|mdx)$/, '')
      .replace(/[-_]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  /**
   * The folder tree of the knowledge base, nested to any depth, sorted by name with `root` (the files
   * at the bundle root) last. Navigation files (index.md, log.md) are not counted (SPEC-0061).
   */
  getCategories(): KbCategory[] {
    const root: KbCategory[] = [];
    const nodes = new Map<string, KbCategory>();
    const node = (id: string): KbCategory => {
      let n = nodes.get(id);
      if (n) return n;
      const parts = id.split('/');
      n = { id, name: parts[parts.length - 1], path: this.folderPath(id), documentCount: 0, subcategories: [] };
      nodes.set(id, n);
      if (parts.length === 1) root.push(n);
      else node(parts.slice(0, -1).join('/')).subcategories.push(n);
      return n;
    };
    for (const doc of this.documents) {
      node(doc.folder); // a folder appears even when it holds only its index.md
      if (isNavigation(doc)) continue;
      // count the document in its folder and every folder above it
      const parts = doc.folder === 'root' ? ['root'] : doc.folder.split('/');
      for (let i = 1; i <= parts.length; i++) node(parts.slice(0, i).join('/')).documentCount++;
    }
    const sort = (list: KbCategory[]) => {
      list.sort((x, y) => (x.id === 'root' ? 1 : y.id === 'root' ? -1 : x.name.localeCompare(y.name)));
      list.forEach((c) => sort(c.subcategories));
      return list;
    };
    return sort(root);
  }

  /**
   * The folder tree split by knowledge base, as kb-explorer shows repositories (SPEC-0083): the main
   * knowledge base first, then each additional root in configured order. An additional root's own
   * folder is removed; its root-level documents go in a `root` folder, as the main base's do.
   * Category ids stay those of getCategories, so getDocuments is unchanged.
   */
  getBases(): KbBase[] {
    const categories = this.getCategories();
    const extraNames = new Set(this.additionalRoots.map((r) => r.name));
    const mainCategories = categories.filter((c) => !extraNames.has(c.id));
    const main: KbBase = {
      // the configured root's last folder, the name kb-server serves it under
      name: path.basename(this.kbPath),
      available: !this.missingRoots.has(this.kbPath),
      documentCount: mainCategories.reduce((n, c) => n + c.documentCount, 0),
      categories: mainCategories,
    };
    const extras = this.additionalRoots.map((root): KbBase => {
      const own = categories.find((c) => c.id === root.name);
      if (this.missingRoots.has(root.path) || !own) {
        return { name: root.name, available: !this.missingRoots.has(root.path), documentCount: 0, categories: [] };
      }
      const rootDocs = this.getDocuments(root.name).length;
      const rootFolder: KbCategory = { id: root.name, name: 'root', path: root.path, documentCount: rootDocs, subcategories: [] };
      return {
        name: root.name,
        available: true,
        documentCount: own.documentCount,
        categories: rootDocs > 0 ? [...own.subcategories, rootFolder] : own.subcategories,
      };
    });
    return [main, ...extras];
  }

  /** The folder on disk of a category id: under its additional root when it starts with one's name, else under the main knowledge base. */
  private folderPath(id: string): string {
    if (id === 'root') return this.kbPath;
    const [first, ...rest] = id.split('/');
    const extra = this.additionalRoots.find((r) => r.name === first);
    return extra ? path.join(extra.path, ...rest) : path.join(this.kbPath, ...id.split('/'));
  }

  /** The documents directly in one folder (a category id such as `domain/model`, or `root`), navigation files left out. */
  getDocuments(folder: string): KbDocument[] {
    return this.documents
      .filter((d) => d.folder === folder && !isNavigation(d))
      .sort((x, y) => x.title.localeCompare(y.title));
  }

  /**
   * Document counts of one knowledge base, or one folder of it, for the health panel (DC-0001); null
   * when the base or folder is unknown. A folder counts its subfolders, except a base's `root` entry
   * (`root`, or an additional root's own name), which holds only the base's own files.
   */
  getScopeStats(scope: KbScope): KbScopeStats | null {
    const base = this.getBases().find((b) => b.name === scope.base);
    if (!base) return null;
    const extra = this.additionalRoots.find((r) => r.name === scope.base);
    const extraNames = this.additionalRoots.map((r) => r.name);
    const inBase = (doc: KbDocument) =>
      extra ? doc.relativePath.startsWith(`${extra.name}/`) : !extraNames.some((n) => doc.relativePath.startsWith(`${n}/`));

    // The folder the scope stands for, as a document's `folder` prefix; null for the whole base.
    let folder: string | null = null;
    let ownFilesOnly = false;
    if (scope.folder !== undefined) {
      const ids: string[] = [];
      const collect = (list: KbCategory[]) => list.forEach((c) => { ids.push(c.id); collect(c.subcategories); });
      collect(base.categories);
      if (!ids.includes(scope.folder)) return null;
      folder = scope.folder;
      ownFilesOnly = folder === 'root' || folder === extra?.name;
    }
    // The base's own files: `root` in the main base, `<name>` in an additional one.
    const baseFolder = extra ? extra.name : 'root';
    const top = folder ?? baseFolder;

    const stats: KbScopeStats = { documents: 0, byType: {}, byStatus: {}, byFolder: {} };
    const add = (counts: Record<string, number>, key: string) => { counts[key] = (counts[key] ?? 0) + 1; };
    for (const doc of this.documents) {
      if (isNavigation(doc) || !inBase(doc)) continue;
      const below = doc.folder === top ? '' : doc.folder.startsWith(`${top}/`) ? doc.folder.slice(top.length + 1) : null;
      // the whole main base: every folder that is not root is below it
      const rel = folder === null && !extra ? (doc.folder === 'root' ? '' : doc.folder) : below;
      if (rel === null || (ownFilesOnly && rel !== '')) continue;
      stats.documents++;
      add(stats.byType, stringField(doc, 'type') ?? UNTYPED);
      add(stats.byStatus, stringField(doc, 'status') ?? 'none');
      add(stats.byFolder, rel === '' ? 'root' : rel.split('/')[0]);
    }
    return stats;
  }

  /**
   * Every document grouped by its OKF `type`, as in the OKF knowledge base explorer's type view: the structured
   * types first in the conventions' order, other types by name, untyped documents last. Navigation
   * files (index.md, log.md) are left out.
   */
  getTypeGroups(): KbTypeGroup[] {
    const byType = new Map<string, KbDocument[]>();
    for (const doc of this.documents) {
      if (isNavigation(doc)) continue;
      const type = stringField(doc, 'type') ?? UNTYPED;
      byType.set(type, [...(byType.get(type) ?? []), doc]);
    }
    const rank = (t: string) => (t === UNTYPED ? 1e6 : TYPE_ORDER.includes(t) ? TYPE_ORDER.indexOf(t) : 1e3);
    return [...byType.keys()]
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
      .map((type) => {
        const docs = byType.get(type)!;
        return { type, count: docs.length, subgroups: typeSubgroups(type, docs) };
      });
  }

  getDocument(docPath: string): KbDocument | undefined {
    return this.documents.find((d) => d.path === docPath || d.relativePath === docPath);
  }

  search(query: string): KbSearchResult[] {
    if (!this.fuse || !query.trim()) return [];
    const results = this.fuse.search(query, { limit: 20 });
    return results.map((r) => ({
      document: r.item,
      score: r.score ?? 1,
      matches: r.matches?.map((m) => m.value ?? '') ?? [],
    }));
  }
}

/** index.md and log.md are navigation (OKF reserved files), not documents to list. */
/**
 * Structured types first, then the document types, as in okf-conventions.md and the OKF knowledge base explorer;
 * use cases and actors follow requirements, patterns follow architecture.
 */
const TYPE_ORDER = [
  'Capability', 'Requirement', 'Use Case', 'Actor', 'Domain Concept', 'Glossary', 'Interface', 'Architecture',
  'Pattern', 'Component', 'Decision', 'Specification', 'Concept Paper', 'Diagram', 'Methodology', 'Assessment',
  'Strategy', 'Reference',
];
const UNTYPED = 'Untyped';
const MATURITY_ORDER = ['implemented', 'partial', 'planned'];

function stringField(doc: KbDocument, key: string): string | undefined {
  const value = doc.frontmatter?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function treeEntry(doc: KbDocument): KbTreeEntry {
  const id = stringField(doc, 'id');
  const status = stringField(doc, 'status');
  return {
    path: doc.path,
    relativePath: doc.relativePath,
    label: id ? `${id} ${doc.title}` : doc.title,
    ...(status ? { status } : {}),
  };
}

/** Capabilities by maturity, requirements functional / non-functional in id order, others by title. */
function typeSubgroups(type: string, docs: KbDocument[]): KbTypeGroup['subgroups'] {
  const entries = (list: KbDocument[]) => list.map(treeEntry);
  const byTitle = [...docs].sort((a, b) => a.title.localeCompare(b.title));
  if (type === 'Capability') {
    const maturity = (d: KbDocument) => stringField(d, 'maturity') ?? 'unspecified';
    const rank = (m: string) => (MATURITY_ORDER.indexOf(m) + 1) || 99;
    return [...new Set(docs.map(maturity))]
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
      .map((label) => ({ label, documents: entries(byTitle.filter((d) => maturity(d) === label)) }));
  }
  if (type === 'Requirement') {
    const id = (d: KbDocument) => stringField(d, 'id') ?? '';
    const byId = [...docs].sort((a, b) => id(a).localeCompare(id(b)));
    return [
      { label: 'Functional', documents: entries(byId.filter((d) => !id(d).startsWith('NFR'))) },
      { label: 'Non-functional', documents: entries(byId.filter((d) => id(d).startsWith('NFR'))) },
    ].filter((g) => g.documents.length > 0);
  }
  return [{ label: type, documents: entries(byTitle) }];
}

function isNavigation(doc: KbDocument): boolean {
  const name = doc.relativePath.split('/').pop();
  return name === 'index.md' || name === 'log.md';
}
