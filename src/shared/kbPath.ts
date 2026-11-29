/**
 * The knowledge server names documents relative to the repository: `<knowledge-base root>/<path>`.
 * The prefix follows the configured root (SPEC-0076); each process sets it when the config loads.
 *
 * Additional roots (cockpit.yaml `knowledgeBase.additionalRoots`) are served under their folder
 * name, both by the knowledge server and by the cockpit's own `KbService`. Their documents keep that
 * prefix everywhere (`openwiki/quickstart.md`); only the main root's prefix is stripped.
 */
let prefix = 'knowledge-base/';
let extraPrefixes: string[] = [];

/** `./docs/wiki/` → `wiki`: the name a root is served under (its last folder). */
export function kbRootName(root: string): string {
  const parts = trimRoot(root).split('/').filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

/** `knowledge-base` → `knowledge-base/`; `./kb/` → `kb/`. Additional roots become `<name>/`. */
export function setKbBundlePrefix(kbRoot: string, additionalRoots: readonly string[] = []): void {
  const root = trimRoot(kbRoot);
  prefix = root ? `${root}/` : '';
  extraPrefixes = additionalRoots.map(kbRootName).filter(Boolean).map((n) => `${n}/`);
}

/** The prefix knowledge-server paths carry, e.g. `knowledge-base/`. */
export function kbBundlePrefix(): string {
  return prefix;
}

/** Every prefix a knowledge-server citation can start with: the main root's, then the additional roots'. */
export function kbCitationPrefixes(): string[] {
  return [prefix, ...extraPrefixes].filter(Boolean);
}

/**
 * A knowledge-base document path as the cockpit's `KbService` knows it: relative to the KB root,
 * forward slashes, without the bundle prefix or a `#anchor` (SPEC-0062). A document of an
 * additional root keeps its `<name>/` prefix.
 */
export function normaliseKbPath(path: string): string {
  let p = path.trim().replace(/\\/g, '/');
  const hash = p.indexOf('#');
  if (hash >= 0) p = p.slice(0, hash);
  p = p.replace(/^\/+/, '');
  if (prefix && p.startsWith(prefix)) p = p.slice(prefix.length);
  return p;
}

/** The knowledge server's path for a `KbService` path: the main root's prefix added unless it is an additional root's document. */
export function kbServerPath(path: string): string {
  return extraPrefixes.some((x) => path.startsWith(x)) ? path : `${prefix}${path}`;
}

/** Whether a path names a Markdown document. */
export function isKbDocumentPath(path: string): boolean {
  return /\.mdx?$/i.test(path);
}

function trimRoot(root: string): string {
  return root.trim().replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '');
}
