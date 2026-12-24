// Git never reads a value from the page as an option (DC-0017).
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitService } from '../../src/main/services/GitService';

let base: string;
let repo: string;
let service: GitService;
let warn: ReturnType<typeof vi.spyOn>;

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const write = (name: string, text: string) => fs.writeFileSync(path.join(repo, name), text);
const state = () => [git('branch', '-a'), git('rev-parse', 'HEAD'), git('status', '--porcelain'), fs.readdirSync(base).sort(), fs.readdirSync(repo).sort()];

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-git-'));
  repo = path.join(base, 'repo');
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'core.autocrlf', 'false');
  write('my file.txt', 'one\n');
  write('-dash.txt', 'one\n');
  git('add', '-A');
  git('commit', '-qm', 'first');
  write('my file.txt', 'one\ntwo\n');
  git('commit', '-qam', 'second');
  service = new GitService(repo, 'main');
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
  fs.rmSync(base, { recursive: true, force: true });
});

describe('GitService', () => {
  it('a value like --output writes no file', async () => {
    write('my file.txt', 'changed\n');
    const target = path.join(base, 'evil');
    const before = state();
    for (const value of [`--output=${target}`, '--output=evil', '-O/etc/passwd', '--no-index', '-']) {
      const commit = await service.getDiff(value);
      expect(commit, value).toEqual({ raw: '', files: [], message: `Invalid commit: ${value}` });
      const file = await service.getFileDiff(value);
      expect(file.raw, value).toBe('');
      expect(file.message, value).toBeTruthy();
    }
    expect(state()).toEqual(before);
    expect(warn.mock.calls.some(([m]) => String(m).startsWith('[git] '))).toBe(true);
    expect((await service.getDiff({ toString: () => 'HEAD' } as unknown as string)).message).toMatch(/^Invalid commit/);
  });

  it('shows the diff of a file whose name starts with a dash', async () => {
    write('-dash.txt', 'one\nunstaged\n');
    const unstaged = await service.getFileDiff('-dash.txt');
    expect(unstaged.raw).toContain('+unstaged');
    expect(unstaged.files).toEqual([{ path: '-dash.txt', additions: 1, deletions: 0 }]);
    expect(unstaged.message).toBeUndefined();
    git('add', '-A');
    expect((await service.getFileDiff('-dash.txt')).raw).toContain('+unstaged');
  });

  it('refuses branch names that start with a dash', async () => {
    git('branch', 'other');
    const before = state();
    for (const name of ['--detach', '-f', '-', '--orphan=x', '-D']) {
      for (const result of [
        await service.createBranch(name),
        await service.checkoutBranch(name),
        await service.deleteBranch(name),
        await service.deleteBranch(name, true),
      ]) expect(result, name).toEqual({ success: false, message: `Invalid branch name: ${name}` });
    }
    expect((await service.checkoutBranch(['other', '--force'] as unknown as string)).success).toBe(false);
    expect(state()).toEqual(before);
  });

  it('a default branch like --output writes no file, and the branches are still listed', async () => {
    const before = state();
    for (const value of [`--output=${path.join(base, 'evil')}`, '--output=evil', '-D']) {
      const branches = await new GitService(repo, value).getBranches();
      expect(branches, value).toMatchObject([{ name: 'main', current: true, aheadDefault: 0, behindDefault: 0, merged: false }]);
      expect(warn.mock.calls.at(-1)![0]).toMatch(/^\[git\] the default branch/);
    }
    expect(state()).toEqual(before);
  });

  it('compares branches with the default branch', async () => {
    git('branch', 'done');
    git('checkout', '-qb', 'feat/ahead');
    write('my file.txt', 'three\n');
    git('commit', '-qam', 'third');
    const branches = await service.getBranches();
    expect(branches.find((b) => b.name === 'feat/ahead')).toMatchObject({ aheadDefault: 1, behindDefault: 0 });
    expect(branches.find((b) => b.name === 'done')).toMatchObject({ merged: true });
  });

  it('ordinary commits, files and branches work', async () => {
    const commit = await service.getDiff(git('rev-parse', 'HEAD'));
    expect(commit.raw).toContain('+two');
    expect(commit.files).toEqual([{ path: 'my file.txt', additions: 1, deletions: 0 }]);
    expect(commit.message).toBeUndefined();
    expect((await service.getDiff('HEAD')).raw).toContain('+two');

    write('my file.txt', 'one\ntwo\nthree\n');
    expect((await service.getFileDiff('my file.txt')).raw).toContain('+three');
    expect((await service.getDiff()).raw).toContain('+three');
    git('checkout', '--', '.');

    expect(await service.createBranch('feat/a')).toMatchObject({ success: true });
    expect(git('branch', '--show-current')).toBe('feat/a');
    expect(await service.checkoutBranch('main')).toMatchObject({ success: true });
    expect(await service.deleteBranch('feat/a')).toMatchObject({ success: true });
    expect(git('branch', '--list', 'feat/a')).toBe('');

    git('branch', 'a\u00a0b'); // Git allows it, so the cockpit does
    expect(await service.deleteBranch('a\u00a0b')).toMatchObject({ success: true });
    expect(await service.checkoutBranch('a b')).toMatchObject({ success: false, message: 'Invalid branch name: a b' });

    const remote = path.join(base, 'remote');
    execFileSync('git', ['clone', '-q', '--bare', repo, remote]);
    execFileSync('git', ['branch', 'feat/remote', 'main'], { cwd: remote });
    git('remote', 'add', 'origin', remote);
    git('fetch', '-q');
    expect((await service.getBranches()).map((b) => b.name)).toContain('origin/feat/remote');
    expect(await service.checkoutBranch('origin/feat/remote')).toMatchObject({ success: true });
    expect(git('rev-parse', 'HEAD')).toBe(git('rev-parse', 'origin/feat/remote'));
    expect(await service.checkoutBranch('feat/remote')).toMatchObject({ success: true });
    expect(git('branch', '--show-current')).toBe('feat/remote');
  });

  it('says why a diff is empty', async () => {
    expect(await service.getFileDiff('my file.txt')).toEqual({ raw: '', files: [], message: 'No changes to show' });
    expect((await service.getDiff('no-such-commit')).message).toMatch(/no-such-commit/);
    expect((await service.getDiff('no-such-commit')).message).not.toContain('\n');
  });
});
