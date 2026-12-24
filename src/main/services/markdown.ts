import matter from 'gray-matter';

const refuse = (language: string) => (): never => {
  throw new Error(`front matter language "${language}" is not supported, only YAML`);
};

/** The language word after the opening `---`, or null when the text has no front matter. */
function frontMatterLanguage(raw: string): string | null {
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  if (!text.startsWith('---') || text[3] === '-') return null;
  return text.slice(3).split('\n', 1)[0].trim().toLowerCase();
}

/**
 * Splits a Markdown file into front matter and content; throws when the front matter is not valid
 * YAML. gray-matter runs `---js` front matter as code, so the language is checked before it sees the
 * text, and its other engines are switched off as well (DC-0015). Call this, never gray-matter itself.
 *
 * Passing options also switches off gray-matter's cache, which returns an invalid file as an empty
 * one on the second read.
 */
export function parseMarkdown(raw: string): { data: Record<string, unknown>; content: string } {
  const language = frontMatterLanguage(raw);
  if (language !== null && !['', 'yaml', 'yml'].includes(language)) refuse(language.slice(0, 20))();
  const { data, content } = matter(raw, { engines: { javascript: refuse('javascript'), json: refuse('json') } });
  return { data, content };
}

/** Logs one line for a Markdown file that is left out, with the first line of the reason. */
export function warnLeftOut(area: string, file: string, err: unknown): void {
  console.warn(`[${area}] left out ${file}: ${(err instanceof Error ? err.message : String(err)).split('\n', 1)[0]}`);
}
