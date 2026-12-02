// The workspace selector's list: saved workspaces and sibling projects, each with its project name
// and GitHub repository (SPEC-0086).
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { WorkspacesService, githubRepo } from '../../src/main/services/WorkspacesService';

type Cb = (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void;

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** parent/{oms, developer-cockpit, knowledge-server, plain} with cockpit.yaml files and fake origins. */
function layout() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-ws-'));
  dirs.push(parent);
  const mk = (name: string, yaml?: string) => {
    const dir = path.join(parent, name);
    fs.mkdirSync(dir);
    if (yaml !== undefined) fs.writeFileSync(path.join(dir, 'cockpit.yaml'), yaml);
    return dir;
  };
  const oms = mk('oms', 'project:\n  name: OMS\n');
  const cockpit = mk('developer-cockpit', 'project:\n  name: Developer Cockpit\n');
  const kb = mk('knowledge-server', 'specs:\n  cli: specs/tools/spec.mjs\n'); // no project name
  const plain = mk('plain'); // no cockpit.yaml
  const origins: Record<string, string> = {
    [oms]: 'https://github.com/tbaderts/oms.git\n',
    [cockpit]: 'git@github.com:tbaderts/developer-cockpit.git\n',
    [kb]: 'ssh://git@github.com/tbaderts/knowledge-server\n',
  };
  const execFile = vi.fn((_cmd: string, args: string[], _opts: unknown, cb: Cb) => {
    const origin = origins[args[1]];
    if (origin) cb(null, origin, '');
    else cb(Object.assign(new Error("fatal: No such remote 'origin'"), { code: 2 }) as never, '', "error: No such remote 'origin'");
  });
  return { parent, oms, cockpit, kb, plain, execFile };
}

describe('WorkspacesService (SPEC-0086)', () => {
  it('lists saved workspaces with project name and GitHub repo (SPEC-0086 AC-6)', async () => {
    const { oms, cockpit, kb, plain, execFile } = layout();
    const svc = new WorkspacesService(execFile as never);
    const list = await svc.list(oms, [cockpit, kb, plain]);

    expect(list.map((w) => [path.basename(w.path), w.name, w.repo, w.available, w.saved, w.current])).toEqual([
      ['oms', 'OMS', 'tbaderts/oms', true, false, true],
      ['developer-cockpit', 'Developer Cockpit', 'tbaderts/developer-cockpit', true, true, false],
      // no project name in its cockpit.yaml: the folder name
      ['knowledge-server', 'knowledge-server', 'tbaderts/knowledge-server', true, true, false],
      // saved, but no cockpit.yaml and no origin: still listed, without a repo
      ['plain', 'plain', '', true, true, false],
    ]);
    // git runs without a shell, against each folder
    expect(execFile).toHaveBeenCalledWith('git', ['-C', oms, 'remote', 'get-url', 'origin'], expect.any(Object), expect.any(Function));
  });

  it('offers siblings with cockpit.yaml and marks missing folders unavailable (SPEC-0086 AC-7)', async () => {
    const { parent, oms, execFile } = layout();
    const gone = path.join(parent, 'deleted-project');
    const svc = new WorkspacesService(execFile as never);
    const list = await svc.list(oms, [gone]);

    expect(list.map((w) => [path.basename(w.path), w.saved, w.available])).toEqual([
      ['oms', false, true],
      ['deleted-project', true, false],
      ['developer-cockpit', false, true],
      ['knowledge-server', false, true],
    ]);
    // a sibling without cockpit.yaml is not offered
    expect(list.map((w) => path.basename(w.path))).not.toContain('plain');
    expect(list.find((w) => !w.available)).toMatchObject({ name: 'deleted-project', repo: '' });
  });

  it('lists each folder once, however it was written', async () => {
    const { oms, cockpit, execFile } = layout();
    const svc = new WorkspacesService(execFile as never);
    const list = await svc.list(oms, [cockpit, `${cockpit}${path.sep}`, oms]);
    expect(list.map((w) => path.basename(w.path))).toEqual(['oms', 'developer-cockpit', 'knowledge-server']);
  });
});

describe('githubRepo (SPEC-0086)', () => {
  it('reads owner/name from GitHub remotes only', () => {
    expect(githubRepo('https://github.com/tbaderts/oms.git')).toBe('tbaderts/oms');
    expect(githubRepo('https://github.com/tbaderts/oms')).toBe('tbaderts/oms');
    expect(githubRepo('git@github.com:tbaderts/developer-cockpit.git')).toBe('tbaderts/developer-cockpit');
    expect(githubRepo('ssh://git@github.com/tbaderts/knowledge-server')).toBe('tbaderts/knowledge-server');
    expect(githubRepo('https://gitlab.com/x/y.git')).toBe('');
    expect(githubRepo('')).toBe('');
  });
});
