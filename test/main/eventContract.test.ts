import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/**
 * DC-0008: the event contract. Every type declared in `EventType` is sent by the main
 * process (`connection:status` by the page's event bus, DC-0016), and the Events table in spec/02-architecture.md lists exactly the declared types.
 *
 * A type counts as sent when it appears as a quoted literal in a file under src/main/ (every other
 * event is sent from the main process; the renderer only listens). Any quoted occurrence under src/main
 * counts, so a type named only in a comment, a comparison or an IPC channel there (e.g. `kb:search`)
 * would pass: accepted in the DC-0008 design, since the check is there to catch types nothing
 * mentions. `EventType` must stay an inline union of string literals; the AC-1 test fails otherwise.
 */

const REPO = path.resolve(__dirname, '..', '..');
const EVENTS_TS = path.join(REPO, 'src', 'shared', 'types', 'events.ts');
const ARCHITECTURE = path.join(REPO, 'spec', '02-architecture.md');
const MAIN = path.join(REPO, 'src', 'main');
const EVENT_BUS = path.join(REPO, 'src', 'renderer', 'lib', 'event-bus.ts');
const REMOVED = ['config:changed', 'kb:updated', 'git:changed'];

/** The quoted members of `export type EventType = … ;`, comments stripped. */
function declaredTypes(source: string): string[] {
  const code = source.replace(/\/\/.*$/gm, '');
  const block = /export\s+type\s+EventType\s*=([\s\S]*?);/.exec(code);
  if (!block) return [];
  return [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/** What the `EventType` union holds besides string literals and `|` (empty when the parse saw everything). */
function unionRest(source: string): string {
  const code = source.replace(/\/\/.*$/gm, '');
  const block = /export\s+type\s+EventType\s*=([\s\S]*?);/.exec(code);
  return block ? block[1].replace(/'[^']+'/g, '').replace(/[|\s]/g, '') : '<no EventType>';
}

/** The backticked names in the first cell of each row of the `## Events` table. */
function tableTypes(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+Events\s*$/.test(l));
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    if (!line.startsWith('|') || /^\|\s*-/.test(line)) continue;
    const first = line.split('|')[1] ?? '';
    out.push(...[...first.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
  }
  return out;
}

/** The declared types that appear as a quoted literal in any of the given texts. */
function sentTypes(declared: string[], texts: string[]): string[] {
  return declared.filter((t) => texts.some((text) => text.includes(`'${t}'`) || text.includes(`"${t}"`)));
}

function checkEventContract(input: { declared: string[]; sent: string[]; table: string[] }): string[] {
  const findings: string[] = [];
  for (const t of input.declared) if (!input.sent.includes(t)) findings.push(`no sender: ${t}`);
  for (const t of input.table) if (!input.declared.includes(t)) findings.push(`not declared: ${t}`);
  for (const t of input.declared) if (!input.table.includes(t)) findings.push(`not in table: ${t}`);
  return findings;
}

function filesUnder(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

function repository() {
  const declared = declaredTypes(fs.readFileSync(EVENTS_TS, 'utf8'));
  const sent = sentTypes(declared, filesUnder(MAIN).map((f) => fs.readFileSync(f, 'utf8')));
  // The page itself knows whether it receives events; nobody sends it that.
  sent.push(...sentTypes(['connection:status'], [fs.readFileSync(EVENT_BUS, 'utf8')]));
  const table = tableTypes(fs.readFileSync(ARCHITECTURE, 'utf8'));
  return { declared, sent, table };
}

describe('event contract (DC-0008)', () => {
  it('the checker reports a type without a sender and an undeclared table row', () => {
    const source = "export type EventType =\r\n  | 'a:sent'\r\n  // 'c:comment' is not a member; nor is this\r\n  | 'x:unsent';\r\n";
    const markdown = [
      '## Events', '', '| Event | Sent by | When |', '|---|---|---|',
      '| `a:sent` | A | always |', '| `y:ghost` | nobody | never |', '', '## Next', '| `z:other` | x | y |',
    ].join('\r\n');
    const declared = declaredTypes(source);
    expect(declared).toEqual(['a:sent', 'x:unsent']);
    expect(tableTypes(markdown)).toEqual(['a:sent', 'y:ghost']);
    const sent = sentTypes(declared, ["broadcast({ type: 'a:sent' })"]);
    expect(checkEventContract({ declared, sent, table: tableTypes(markdown) })).toEqual([
      'no sender: x:unsent',
      'not declared: y:ghost',
      'not in table: x:unsent',
    ]);
  });

  it('EventType declares no unused types', () => {
    const { declared } = repository();
    expect(declared).toContain('file:changed');
    expect(unionRest(fs.readFileSync(EVENTS_TS, 'utf8'))).toBe('');
    expect(unionRest("export type EventType =\n  | 'a:x'\n  | AiEventType;\n")).toBe('AiEventType');
    for (const t of REMOVED) expect(declared).not.toContain(t);
  });

  it('the event contract holds for the repository', () => {
    const { declared, sent, table } = repository();
    expect(table).toContain('file:changed');
    expect(checkEventContract({ declared, sent, table })).toEqual([]);
  });

  it('the architecture document matches the declared types', () => {
    const doc = fs.readFileSync(ARCHITECTURE, 'utf8');
    for (const t of REMOVED) expect(doc).not.toContain(t);
  });
});
