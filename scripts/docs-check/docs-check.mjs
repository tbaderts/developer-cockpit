#!/usr/bin/env node
/**
 * docs-check: structural rules for the cockpit's documentation (DC-0004). A port of the oms
 * repository's tools/docs-check (SPEC-0117) without dependencies, plus rules for this repository.
 *
 * Rules (each finding is printed as `ERROR <file> [<RULE>]: <message>`):
 * - MISSING      a configured file (README, source, index, cockpit.yaml) or a `required` file does not exist
 * - SECTIONS     a required `##` section of the README is missing (case-insensitive prefix match), or
 *                a section named in `readme.sectionLinks` does not link its file
 * - SVG-COUNT    the README embeds fewer repository-local SVGs than required
 * - SVG-RULES    an embedded SVG is malformed, scriptable, references outside itself, embeds
 *                raster data or would be unreadable in a dark theme
 * - LINKS        a relative link or image target does not exist
 * - RETIRED      a retired term appears in live documentation
 * - ABSENT       a file that must not exist does
 * - VIEWS        a sidebar view (NAV_ITEMS label) is not named in the README's Features section
 * - CONFIG-KEYS  a top-level cockpit.yaml key (projectConfigSchema) is not named, in backticks, in
 *                the README's Configuration section
 * - INDEX        the docs index does not link every document, or cockpit.yaml's knowledge-base
 *                root is not the docs folder
 *
 * Usage: node scripts/docs-check/docs-check.mjs [--root <dir>] [--config <file>]
 * Exit codes: 0 clean, 1 findings, 2 usage or configuration error.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'release', 'test-results', 'playwright-report']);

/**
 * All repository-relative file paths (posix separators), excluding generated and vendored folders.
 * `dirs` collects the folders visited, with their exact case.
 */
function walk(root, dirs = new Set()) {
  const out = [];
  const visit = (rel) => {
    for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) { dirs.add(p); visit(p); }
      } else if (entry.isFile()) {
        out.push(p);
      }
    }
  };
  visit('');
  return out;
}

/** Glob to RegExp: `**​/` any number of directories, `*` anything but a slash. */
function globRe(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
    } else if (c === '*') {
      re += '[^/]*';
    } else {
      re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

const matchAny = (globs, p) => globs.some((g) => globRe(g).test(p));

/** Text with Windows line endings turned into `\n`. */
const lf = (text) => text.replace(/\r\n?/g, '\n');

/** Markdown with fenced code blocks and inline code blanked out (line numbers kept). */
function stripCode(md) {
  return lf(md)
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
}

/** Link and image targets in markdown: [{ target, image }]. */
function linksOf(md) {
  const text = stripCode(md);
  const out = [];
  for (const m of text.matchAll(/(!?)\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) {
    out.push({ target: m[2], image: m[1] === '!' });
  }
  // Reference-style definitions, `[label]: target "title"` (footnotes `[^1]:` are not links).
  for (const m of text.matchAll(/^ {0,3}\[(?!\^)[^\]]+\]:[ \t]*<?([^\s>]+)>?/gm)) out.push({ target: m[1], image: false });
  for (const m of text.matchAll(/<img\b[^>]*?\ssrc=["']([^"']+)["']/gi)) out.push({ target: m[1], image: true });
  for (const m of text.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/gi)) out.push({ target: m[1], image: false });
  return out;
}

const isExternal = (t) => /^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('//');

/** Repository-relative posix path a relative link resolves to, or null for external or anchor-only links. */
function resolveLink(fromFile, target) {
  if (isExternal(target) || target.startsWith('#')) return null;
  let t = target.split('#')[0].split('?')[0];
  try { t = decodeURIComponent(t); } catch { /* keep as written */ }
  if (!t) return null;
  const base = t.startsWith('/') ? '' : posix.dirname(fromFile);
  return posix.normalize(posix.join(base, t.replace(/^\/+/, ''))).replace(/\/$/, '');
}

/** `##` headings, outside code. */
const headingsOf = (md) => [...stripCode(md).matchAll(/^##[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)].map((m) => m[1].trim());

/** Text of the `## <name>` section, up to the next `##` heading. */
function sectionText(md, name) {
  const lines = lf(md).split('\n');
  const start = lines.findIndex((l) => /^##\s/.test(l) && l.replace(/^##\s+/, '').toLowerCase().startsWith(name.toLowerCase()));
  if (start < 0) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).join('\n');
}

// ---------------------------------------------------------------- sources

/** The `label` values of the `NAV_ITEMS` array in navigation.ts, in order. */
export function navLabels(text) {
  const m = lf(text).match(/export const NAV_ITEMS\b[^=]*=\s*\[([\s\S]*?)\n\];/);
  if (!m) return [];
  return [...m[1].matchAll(/\blabel:\s*(['"])(.*?)\1/g)].map((x) => x[2]);
}

/** The top-level keys of `projectConfigSchema = z.object({ … })` in projectConfig.ts, in order. */
export function schemaKeys(text) {
  const m = lf(text).match(/export const projectConfigSchema\s*=\s*z\.object\(\{\n([\s\S]*?)\n\}\);/);
  if (!m) return [];
  return [...m[1].matchAll(/^  ([A-Za-z_$][\w$]*)\s*:/gm)].map((x) => x[1]);
}

/** `knowledgeBase.root` from cockpit.yaml text, read without a YAML parser. */
function knowledgeBaseRoot(text) {
  const lines = lf(text).split('\n');
  const start = lines.findIndex((l) => /^knowledgeBase:\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  for (const l of lines.slice(start + 1)) {
    if (/^\S/.test(l)) break;
    const root = l.match(/^\s+root:\s*(['"]?)([^'"#\s]+)\1\s*(#.*)?$/);
    if (root) return root[2];
  }
  return null;
}

// ---------------------------------------------------------------- SVG

const SKIP_BEFORE_DRAWING = new Set(['defs', 'style', 'title', 'desc', 'metadata']);

/** Problems with one SVG file's text; empty when it passes every rule. */
export function svgProblems(text) {
  const problems = [];
  const body = text
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '');

  // Well-formedness: balanced tags, quoted attributes, a single root, no stray '<'.
  const tags = [];
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let last = 0;
  let wellFormed = true;
  const stack = [];
  let roots = 0;
  for (const m of body.matchAll(tagRe)) {
    const between = body.slice(last, m.index);
    if (between.includes('<') || (stack.length === 0 && between.trim())) wellFormed = false;
    last = m.index + m[0].length;
    const [, close, name, attrText, selfClose] = m;
    if (close) {
      if (attrText.trim() || selfClose || stack.pop() !== name) wellFormed = false;
      continue;
    }
    const attrs = {};
    for (const a of attrText.matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] ?? a[3];
    tags.push({ name, attrs, depth: stack.length });
    if (stack.length === 0) roots++;
    if (!selfClose) stack.push(name);
  }
  if (body.slice(last).includes('<') || body.slice(last).trim()) wellFormed = false;
  if (stack.length || roots !== 1) wellFormed = false;
  if (!wellFormed) problems.push('not well-formed XML (unbalanced tags, unquoted attributes or stray "<")');
  if (!tags.length) return problems.length ? problems : ['not well-formed XML (no elements)'];

  const root = tags[0];
  if (root.name !== 'svg') problems.push(`root element is <${root.name}>, not <svg>`);
  if (!root.attrs.viewBox) problems.push('the <svg> root has no viewBox');

  for (const t of tags) {
    if (t.name === 'script') problems.push('contains <script>');
    if (t.name === 'foreignObject') problems.push('contains <foreignObject>');
    if (t.name === 'image') problems.push('contains <image> (raster or external content)');
    for (const key of ['href', 'xlink:href']) {
      if (key in t.attrs && !t.attrs[key].startsWith('#')) problems.push(`${key}="${t.attrs[key]}" points outside the file`);
    }
  }
  if (/\son[a-z]+\s*=/i.test(body)) problems.push('contains an event-handler attribute (on…=)');

  // Theme legibility: an opaque full-size background first, or explicit dark-mode styles.
  const darkStyles = /@media[^{]*prefers-color-scheme\s*:\s*dark/i.test(text);
  if (!darkStyles && root.name === 'svg') {
    const vb = (root.attrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
    let skipDepth = -1;
    let first = null;
    for (const t of tags.slice(1)) {
      if (skipDepth >= 0 && t.depth > skipDepth) continue;
      skipDepth = -1;
      if (t.depth === 1 && SKIP_BEFORE_DRAWING.has(t.name)) { skipDepth = 1; continue; }
      first = t;
      break;
    }
    const a = first?.attrs ?? {};
    const fill = (a.fill ?? '').trim().toLowerCase();
    const full = (v, size) => v === '100%' || Number(v) >= size;
    const at0 = (v) => v === undefined || Number(v) === 0 || v === '0%';
    const opaque = fill && fill !== 'none' && fill !== 'transparent' && !/^rgba\(.*,\s*0(\.\d+)?\)$/.test(fill)
      && !/^#([0-9a-f]{4}|[0-9a-f]{8})$/.test(fill) && !(Number(a['fill-opacity'] ?? 1) < 1) && !(Number(a.opacity ?? 1) < 1);
    const ok = first?.name === 'rect' && opaque && at0(a.x) && at0(a.y)
      && vb.length === 4 && full(a.width, vb[2]) && full(a.height, vb[3]);
    if (!ok) {
      problems.push('no background: the first drawn element must be an opaque full-size <rect>, or the file needs @media (prefers-color-scheme: dark) styles');
    }
  }
  return [...new Set(problems)];
}

// ---------------------------------------------------------------- repository check

/** Run every rule over the repository at `root` with the given configuration. */
export function checkRepo(root, config) {
  const errors = [];
  const err = (file, rule, message) => errors.push({ file, rule, message });
  const dirSet = new Set();
  const files = walk(root, dirSet);
  const fileSet = new Set(files);
  // Inside the walked tree the exact-case sets decide, so a link that only works on a
  // case-insensitive file system (Windows, macOS) fails here as it would on GitHub. Paths outside
  // it (skipped folders, above the root) fall back to the file system.
  const outsideWalk = (rel) => rel.startsWith('../') || rel === '..' || SKIP_DIRS.has(rel.split('/')[0]);
  const exists = (rel) => rel === '' || fileSet.has(rel) || dirSet.has(rel) || (outsideWalk(rel) && existsSync(join(root, rel)));
  const read = (rel) => readFileSync(join(root, rel), 'utf8');
  const checkedSvgs = new Set();

  const localSvgs = (file, md) => [...new Set(linksOf(md)
    .filter((l) => l.image)
    .map((l) => resolveLink(file, l.target))
    .filter((p) => p && p.toLowerCase().endsWith('.svg') && exists(p)))];

  const checkSvgs = (svgs) => {
    for (const svg of svgs) {
      if (checkedSvgs.has(svg)) continue;
      checkedSvgs.add(svg);
      for (const p of svgProblems(read(svg))) err(svg, 'SVG-RULES', p);
    }
  };

  // README: sections, SVG count, views and configuration keys.
  const readme = config.readme;
  let readmeText = null;
  if (readme) {
    if (!exists(readme.file)) {
      err(readme.file, 'MISSING', 'the README does not exist');
    } else {
      readmeText = read(readme.file);
      const heads = headingsOf(readmeText).map((h) => h.toLowerCase());
      for (const s of readme.sections ?? []) {
        if (!heads.some((h) => h.startsWith(s.toLowerCase()))) err(readme.file, 'SECTIONS', `missing section "## ${s}"`);
      }
      // A section that must link a given file (e.g. License → LICENSE); a missing section is reported above.
      for (const [s, target] of Object.entries(readme.sectionLinks ?? {})) {
        if (!heads.some((h) => h.startsWith(s.toLowerCase()))) continue;
        const linked = linksOf(sectionText(readmeText, s)).some((l) => resolveLink(readme.file, l.target) === target);
        if (!linked) err(readme.file, 'SECTIONS', `the "## ${s}" section does not link ${target}`);
      }
      const svgs = localSvgs(readme.file, readmeText);
      if (svgs.length < (readme.minSvg ?? 0)) {
        err(readme.file, 'SVG-COUNT', `embeds ${svgs.length} repository-local SVG(s), needs at least ${readme.minSvg}`);
      }
    }
  }

  const documented = (rule, cfg, extract, render, what) => {
    if (!cfg || readmeText === null) return;
    if (!exists(cfg.source)) { err(cfg.source, 'MISSING', `the source of the ${what} does not exist`); return; }
    const names = extract(read(cfg.source));
    if (!names.length) { err(cfg.source, rule, `no ${what} found; has the source's layout changed?`); return; }
    const section = sectionText(readmeText, cfg.section);
    for (const name of names) {
      if (!section.includes(render(name))) {
        err(readme.file, rule, `the "## ${cfg.section}" section does not mention ${render(name)} (${what} in ${cfg.source})`);
      }
    }
  };
  documented('VIEWS', config.views, navLabels, (n) => n, 'sidebar views');
  documented('CONFIG-KEYS', config.configKeys, schemaKeys, (n) => `\`${n}\``, 'cockpit.yaml keys');

  // Embedded SVGs.
  for (const file of files.filter((f) => matchAny(config.svgDocs ?? [], f) && f.endsWith('.md'))) {
    checkSvgs(localSvgs(file, read(file)));
  }

  // Links.
  for (const file of files.filter((f) => matchAny(config.linkChecked ?? [], f))) {
    for (const { target } of linksOf(read(file))) {
      const p = resolveLink(file, target);
      if (p !== null && !exists(p)) err(file, 'LINKS', `broken link: ${target}`);
    }
  }

  // Retired terms.
  const terms = (config.retiredTerms ?? []).map((t) => ({
    term: t,
    re: new RegExp(`(?<![\\w-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`),
  }));
  for (const file of files) {
    if (!matchAny(config.liveDocs ?? [], file)) continue;
    lf(read(file)).split('\n').forEach((line, i) => {
      for (const { term, re } of terms) {
        if (re.test(line)) err(file, 'RETIRED', `line ${i + 1} mentions retired term "${term}"`);
      }
    });
  }

  // Files that must exist (e.g. LICENSE).
  for (const p of config.required ?? []) {
    if (!exists(p)) err(p, 'MISSING', `required file ${p} does not exist`);
  }

  // Files that must not exist.
  for (const p of config.absent ?? []) {
    if (exists(p)) err(p, 'ABSENT', 'this file must not exist');
  }

  // Documentation index and the knowledge-base root.
  const idx = config.docsIndex;
  if (idx) {
    if (!exists(idx.index)) {
      err(idx.index, 'MISSING', 'the documentation index does not exist');
    } else {
      const linked = new Set(linksOf(read(idx.index)).map((l) => resolveLink(idx.index, l.target)).filter(Boolean));
      const docs = files.filter((f) => posix.dirname(f) === idx.dir && f.endsWith('.md') && f !== idx.index);
      for (const doc of docs.sort()) {
        if (!linked.has(doc)) err(idx.index, 'INDEX', `does not link ${posix.basename(doc)}`);
      }
    }
    if (!exists(idx.cockpitYaml)) {
      err(idx.cockpitYaml, 'MISSING', 'cockpit.yaml does not exist');
    } else {
      const kbRoot = knowledgeBaseRoot(read(idx.cockpitYaml));
      if (kbRoot !== idx.dir) {
        err(idx.cockpitYaml, 'INDEX', `knowledgeBase.root is ${kbRoot ?? 'not set'}, but the documentation is in ${idx.dir}`);
      }
    }
  }

  errors.sort((a, b) => a.file.localeCompare(b.file) || a.rule.localeCompare(b.rule) || a.message.localeCompare(b.message));
  return { errors };
}

// ---------------------------------------------------------------- CLI

function main(argv) {
  const opts = { root: process.cwd(), config: join(dirname(fileURLToPath(import.meta.url)), 'docs-check.config.json') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) opts.root = argv[++i];
    else if (argv[i] === '--config' && argv[i + 1]) opts.config = argv[++i];
    else { console.error(`docs-check: unknown or incomplete argument ${argv[i]}`); return 2; }
  }
  const root = resolve(opts.root);
  if (!existsSync(root) || !statSync(root).isDirectory()) { console.error(`docs-check: no such directory ${root}`); return 2; }
  let config;
  try { config = JSON.parse(readFileSync(opts.config, 'utf8')); } catch (e) { console.error(`docs-check: cannot read config ${opts.config}: ${e.message}`); return 2; }
  const { errors } = checkRepo(root, config);
  for (const e of errors) console.log(`ERROR ${e.file} [${e.rule}]: ${e.message}`);
  console.log(`docs-check: ${errors.length} error(s)`);
  return errors.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
