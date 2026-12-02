/** An additional knowledge root: the name its documents are listed under (`<name>/<path>`) and its folder. */
export interface KbRoot {
  name: string;
  path: string;
}

export interface KbDocument {
  path: string;
  relativePath: string;
  title: string;
  /** Top-level section of the knowledge base (`root` for files at the bundle root). */
  category: string;
  /** The folder that holds it, relative to the knowledge base, `/`-separated (`root` at the bundle root). */
  folder: string;
  content: string;
  frontmatter: Record<string, unknown>;
  lastModified: number;
}

/** A folder of the knowledge base; nested to any depth (SPEC-0061). */
export interface KbCategory {
  /** Folder path relative to the knowledge base (`domain/model`), or `root`; pass it to getDocuments. */
  id: string;
  /** Last path segment, shown in the tree. */
  name: string;
  path: string;
  /** Documents in this folder and below, navigation files (index.md, log.md) not counted. */
  documentCount: number;
  subcategories: KbCategory[];
}

/** One knowledge base in the Folders tree: the main root or an additional root (SPEC-0083). */
export interface KbBase {
  /** Shown as the section header: the root's last folder name (`knowledge-base`, `openwiki`). */
  name: string;
  /** False when the configured folder does not exist; such a base has no categories. */
  available: boolean;
  /** Documents in this base, navigation files (index.md, log.md) not counted. */
  documentCount: number;
  /** Its folder tree with the base's own folder removed; ids are unchanged, so getDocuments works. */
  categories: KbCategory[];
}

/** One document in the type view: what the tree shows, without the content. */
export interface KbTreeEntry {
  path: string;
  relativePath: string;
  /** The title, led by the requirement id when there is one (`FR-001 Submit`). */
  label: string;
  status?: string;
}

/**
 * The documents of one OKF type, as the KB explorer's type view groups them: capabilities by
 * maturity, requirements functional / non-functional, any other type in one subgroup.
 */
export interface KbTypeGroup {
  type: string;
  count: number;
  subgroups: { label: string; documents: KbTreeEntry[] }[];
}

export interface KbSearchResult {
  document: KbDocument;
  score: number;
  matches: string[];
}

/** A finding of the knowledge base checker (`tools/okf-check`), file relative to the bundle (SPEC-0064). */
export interface KbFinding {
  file: string;
  rule: string;
  message: string;
}

/** The checker's statistics over the documents (index.md and log.md not counted). */
export interface KbStats {
  documents: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  /** Top-level folder, `root` for the bundle root. */
  byFolder: Record<string, number>;
  requirements: { total: number; byImplementation: Record<string, number>; byPriority: Record<string, number> };
  /** Archived documents left out; `due` means older than reviewAfterDays (null: no review period set). */
  reviewAge: { reviewAfterDays: number | null; current: number; due: number; unknown: number };
  /** Whether git could date the `repo:` sources for the drift warning. */
  drift: 'checked' | 'unavailable';
}

/** Help a checker may give for its rules, by rule code (DC-0001). */
export interface KbRuleHelp {
  description?: string;
  fix?: string;
}

/** `okf-check <bundle> --json`: errors fail the check, warnings ask for a review. */
export interface KbHealthReport {
  concepts: number;
  errors: KbFinding[];
  warnings: KbFinding[];
  stats: KbStats;
  /** Optional: what each rule checks and how to fix a finding. */
  rules?: Record<string, KbRuleHelp>;
}

/** What the Health panel looks at: a knowledge base, or one folder (a category id from getBases) in it (DC-0001). */
export interface KbScope {
  /** KbBase.name */
  base: string;
  folder?: string;
}

/** Document counts of a scope; navigation files (index.md, log.md) not counted (DC-0001). */
export interface KbScopeStats {
  documents: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  /** First folder below the scope; `root` for documents directly in it. */
  byFolder: Record<string, number>;
}

export type KbScopeStatsResult = { ok: true; stats: KbScopeStats } | { ok: false; message: string };

/** Entries the index fix adds to one folder index (bundle-relative path). */
export interface KbIndexChange {
  index: string;
  created: boolean;
  documents: string[];
  sections: string[];
}

/** `okf-check <bundle> --fix-indexes --json`; `applied` is false for a dry run. */
export interface KbIndexFixResult {
  applied: boolean;
  changes: KbIndexChange[];
}
