// DockerFreshness adds image build time, newer-image and source-changed flags to the container rows (SPEC-0084).
import { describe, expect, it, vi } from 'vitest';
import * as path from 'path';
import { DockerFreshness } from '../../src/main/services/DockerFreshness';
import type { DockerContainer } from '../../src/shared/types/docker';

type Cb = (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void;

const WD = path.join(path.sep, 'ws', 'app');
const CTX = path.join(WD, 'core');

interface FakeWorld {
  /** docker inspect: per container id. */
  containers: Record<string, { image: string; ref: string; labels?: Record<string, string> }>;
  /** docker image inspect: images known to the daemon. */
  images: { id: string; created: string; tags: string[] }[];
  /** docker compose config: service → build context (undefined: no build). */
  services?: Record<string, string | undefined>;
  /** git log -1 in a context: `<epoch s>\t<hash>\t<subject>`, '' for none. */
  log?: string;
  /** git status --porcelain -z output (paths relative to the top). */
  status?: string;
  top?: string;
  fail?: Partial<Record<'inspect' | 'image' | 'compose' | 'git', boolean>>;
}

function fakeExec(world: FakeWorld) {
  const calls: { cmd: string; args: string[] }[] = [];
  const execFile = vi.fn((cmd: string, args: string[], _opts: unknown, cb: Cb) => {
    calls.push({ cmd, args });
    const fail = (what: keyof NonNullable<FakeWorld['fail']>) => {
      cb(Object.assign(new Error(`${what} failed`), { code: 1 }) as unknown as NodeJS.ErrnoException, '', 'boom');
      return true;
    };
    if (cmd === 'git') {
      if (world.fail?.git && fail('git')) return;
      const sub = args[2];
      if (sub === 'log') return cb(null, world.log ?? '', '');
      if (sub === 'status') return cb(null, world.status ?? '', '');
      if (sub === 'rev-parse') return cb(null, `${world.top ?? WD}\n`, '');
      return cb(null, '', '');
    }
    if (args[0] === 'inspect') {
      if (world.fail?.inspect && fail('inspect')) return;
      const out = args.slice(1).map((id) => {
        const c = world.containers[id];
        return { Id: `${id}full`, Image: c.image, Config: { Image: c.ref, Labels: c.labels ?? {} } };
      });
      return cb(null, JSON.stringify(out), '');
    }
    if (args[0] === 'image' && args[1] === 'inspect') {
      if (world.fail?.image && fail('image')) return;
      const wanted = args.slice(2);
      const found = world.images.filter((img) => wanted.some((w) => w === img.id || img.tags.includes(w)));
      const missing = wanted.filter((w) => !world.images.some((img) => w === img.id || img.tags.includes(w)));
      const json = JSON.stringify(found.map((img) => ({ Id: img.id, Created: img.created, RepoTags: img.tags })));
      // Like the real CLI: found images on stdout, and a non-zero exit when any reference is missing.
      if (missing.length) return cb(Object.assign(new Error('No such image'), { code: 1 }) as unknown as NodeJS.ErrnoException, json, `Error: No such image: ${missing[0]}`);
      return cb(null, json, '');
    }
    if (args[0] === 'compose') {
      if (world.fail?.compose && fail('compose')) return;
      const services = Object.fromEntries(
        Object.entries(world.services ?? {}).map(([name, ctx]) => [name, ctx ? { image: `${name}:latest`, build: { context: ctx } } : { image: 'x' }]),
      );
      return cb(null, JSON.stringify({ name: 'app', services }), '');
    }
    cb(null, '', '');
  });
  return { execFile, calls };
}

const row = (id: string, name: string, image: string): DockerContainer => ({
  id, name, image, status: 'running', health: '', state: 'Up', cpu: '', memory: '', ports: '',
});

const composeLabels = (service: string) => ({
  'com.docker.compose.project': 'app',
  'com.docker.compose.project.working_dir': WD,
  'com.docker.compose.project.config_files': path.join(WD, 'docker-compose.yml'),
  'com.docker.compose.service': service,
});

const BUILT = '2026-11-29T15:54:40Z';
const BUILT_S = Date.parse(BUILT) / 1000;

function service(world: FakeWorld, opts: { now?: () => number; mtime?: (f: string) => Promise<number | undefined> } = {}) {
  const { execFile, calls } = fakeExec(world);
  const svc = new DockerFreshness(execFile as never, 'docker', 'git', opts.now ?? (() => 0), opts.mtime ?? (async () => undefined));
  return { svc, calls, execFile };
}

describe('DockerFreshness: image build time and newer image (SPEC-0084)', () => {
  it('sets imageCreated from the container\'s image (SPEC-0084 AC-1)', async () => {
    const { svc } = service({
      containers: { c1: { image: 'sha256:aaa', ref: 'core:latest' } },
      images: [{ id: 'sha256:aaa', created: BUILT, tags: ['core:latest'] }],
    });
    const [c] = await svc.annotate([row('c1', 'core', 'core:latest')]);
    expect(c.imageCreated).toBe(BUILT);
    expect(c.newerImage).toBe(false);
  });

  it('flags a newer image when the tag resolves to another id (SPEC-0084 AC-2)', async () => {
    const { svc } = service({
      containers: {
        old: { image: 'sha256:old', ref: 'core:latest' },
        cur: { image: 'sha256:pg', ref: 'postgres:18.6' },
        gone: { image: 'sha256:gone', ref: 'removed' },
      },
      images: [
        { id: 'sha256:old', created: BUILT, tags: [] },
        { id: 'sha256:new', created: '2026-11-30T10:00:00Z', tags: ['core:latest'] },
        { id: 'sha256:pg', created: '2026-08-13T19:15:26Z', tags: ['postgres:18.6'] },
        { id: 'sha256:gone', created: BUILT, tags: [] },
      ],
    });
    const rows = await svc.annotate([row('old', 'core', 'core:latest'), row('cur', 'db', 'postgres:18.6'), row('gone', 'x', 'removed')]);
    expect(rows.map((r) => [r.name, r.newerImage, r.imageCreated])).toEqual([
      ['core', true, BUILT], // the container still runs the old image of core:latest
      ['db', false, '2026-08-13T19:15:26Z'],
      // `removed` (= removed:latest) no longer exists: the CLI exits non-zero, the found images still count
      ['x', false, BUILT],
    ]);
  });

  it('a failing image lookup leaves only the image fields empty (SPEC-0084 AC-7)', async () => {
    const { svc } = service({
      containers: { c1: { image: 'sha256:aaa', ref: 'core:latest' } },
      images: [],
      fail: { image: true },
    });
    const [c] = await svc.annotate([row('c1', 'core', 'core:latest')]);
    expect(c).toEqual(row('c1', 'core', 'core:latest'));
  });

  it('a failing container inspect returns the rows unchanged (SPEC-0084 AC-7)', async () => {
    const { svc } = service({ containers: {}, images: [], fail: { inspect: true } });
    const rows = [row('c1', 'core', 'core:latest')];
    expect(await svc.annotate(rows)).toEqual(rows);
  });
});

describe('DockerFreshness: source changed since the build (SPEC-0084)', () => {
  const builtWorld = (extra: Partial<FakeWorld> = {}): FakeWorld => ({
    containers: {
      core: { image: 'sha256:core', ref: 'core:latest', labels: composeLabels('core') },
      db: { image: 'sha256:pg', ref: 'postgres:18.6', labels: composeLabels('db') },
      loose: { image: 'sha256:pg', ref: 'postgres:18.6' }, // not started by compose
    },
    images: [
      { id: 'sha256:core', created: BUILT, tags: ['core:latest'] },
      { id: 'sha256:pg', created: '2026-08-13T19:15:26Z', tags: ['postgres:18.6'] },
    ],
    services: { core: CTX, db: undefined },
    ...extra,
  });
  const rows = () => [row('core', 'core', 'core:latest'), row('db', 'db', 'postgres:18.6'), row('loose', 'loose', 'postgres:18.6')];

  it('flags source changed when a commit in the build context is newer (SPEC-0084 AC-3)', async () => {
    const { svc, calls } = service(builtWorld({ log: `${BUILT_S + 86400}\t1f9a28d\tfeat: bust and correct\n` }));
    const [core] = await svc.annotate(rows());
    expect(core.sourceChange).toEqual({
      kind: 'commit',
      at: new Date((BUILT_S + 86400) * 1000).toISOString(),
      commit: '1f9a28d',
      subject: 'feat: bust and correct',
    });
    const log = calls.find((c) => c.cmd === 'git' && c.args.includes('log'))!;
    expect(log.args.slice(0, 2)).toEqual(['-C', CTX]);
    const compose = calls.find((c) => c.args[0] === 'compose')!;
    expect(compose.args).toEqual(['compose', '-p', 'app', '--project-directory', WD, '-f', path.join(WD, 'docker-compose.yml'), 'config', '--format', 'json']);
  });

  it('flags uncommitted changes newer than the image, and nothing when all is older (SPEC-0084 AC-4)', async () => {
    const top = WD;
    const status = ' M core/src/Main.java\0?? core/notes.md\0R  core/new.txt\0core/old.txt\0 D core/gone.txt\0';
    const times: Record<string, number> = {
      [path.join(top, 'core/src/Main.java')]: (BUILT_S + 3600) * 1000,
      [path.join(top, 'core/notes.md')]: (BUILT_S - 60) * 1000,
      [path.join(top, 'core/new.txt')]: (BUILT_S - 120) * 1000,
    };
    const older = `${BUILT_S - 86400}\tabc1234\tolder commit\n`;

    const newer = service(builtWorld({ log: older, status, top }), { mtime: async (f) => times[f] });
    const [core] = await newer.svc.annotate(rows());
    expect(core.sourceChange).toEqual({ kind: 'uncommitted', at: new Date((BUILT_S + 3600) * 1000).toISOString() });

    delete times[path.join(top, 'core/src/Main.java')];
    const clean = service(builtWorld({ log: older, status, top }), { mtime: async (f) => times[f] });
    const [same] = await clean.svc.annotate(rows());
    expect(same.sourceChange).toBeUndefined();
    expect(same.imageCreated).toBe(BUILT);
  });

  it('skips the source check for images compose does not build (SPEC-0084 AC-5)', async () => {
    const { svc, calls } = service(builtWorld({ log: `${BUILT_S + 86400}\tabc\tnew\n` }));
    const [, db, loose] = await svc.annotate(rows());
    expect(db.imageCreated).toBe('2026-08-13T19:15:26Z');
    expect(db.sourceChange).toBeUndefined();
    expect(loose.imageCreated).toBe('2026-08-13T19:15:26Z');
    expect(loose.sourceChange).toBeUndefined();
    // git ran only for the one build context
    const contexts = new Set(calls.filter((c) => c.cmd === 'git').map((c) => c.args[1]));
    expect([...contexts]).toEqual([CTX]);
  });

  it('a failing compose or git lookup leaves only sourceChange empty (SPEC-0084 AC-7)', async () => {
    for (const fail of [{ compose: true }, { git: true }]) {
      const { svc } = service(builtWorld({ log: `${BUILT_S + 86400}\tabc\tnew\n`, fail }));
      const [core] = await svc.annotate(rows());
      expect(core.sourceChange).toBeUndefined();
      expect(core.imageCreated).toBe(BUILT);
      expect(core.newerImage).toBe(false);
    }
  });
});

describe('DockerFreshness: source check cache (SPEC-0084)', () => {
  it('runs compose and git at most once per project per 60 s (SPEC-0084 AC-8)', async () => {
    let t = 1_000_000;
    const world: FakeWorld = {
      containers: { core: { image: 'sha256:core', ref: 'core:latest', labels: composeLabels('core') } },
      images: [{ id: 'sha256:core', created: BUILT, tags: ['core:latest'] }],
      services: { core: CTX },
      log: `${BUILT_S + 86400}\tabc\tnew\n`,
    };
    const { svc, calls } = service(world, { now: () => t });
    const count = (pred: (c: { cmd: string; args: string[] }) => boolean) => calls.filter(pred).length;
    const compose = (c: { args: string[] }) => c.args[0] === 'compose';
    const gitLog = (c: { cmd: string; args: string[] }) => c.cmd === 'git' && c.args[2] === 'log';
    const imageInspect = (c: { args: string[] }) => c.args[0] === 'image';

    for (const offset of [0, 5_000, 59_000]) {
      t = 1_000_000 + offset;
      const [core] = await svc.annotate([row('core', 'core', 'core:latest')]);
      expect(core.sourceChange?.kind).toBe('commit'); // served from the cache after the first call
    }
    expect(count(compose)).toBe(1);
    expect(count(gitLog)).toBe(1);
    expect(count(imageInspect)).toBe(3); // images are inspected on every refresh

    t = 1_000_000 + 61_000;
    await svc.annotate([row('core', 'core', 'core:latest')]);
    expect(count(compose)).toBe(2);
    expect(count(gitLog)).toBe(2);
  });

  it('caches a failed source check too, so a broken project is not retried every refresh (SPEC-0084 AC-8)', async () => {
    let t = 0;
    const { svc, calls } = service(
      {
        containers: { core: { image: 'sha256:core', ref: 'core:latest', labels: composeLabels('core') } },
        images: [{ id: 'sha256:core', created: BUILT, tags: ['core:latest'] }],
        fail: { compose: true },
      },
      { now: () => t },
    );
    await svc.annotate([row('core', 'core', 'core:latest')]);
    t = 30_000;
    await svc.annotate([row('core', 'core', 'core:latest')]);
    expect(calls.filter((c) => c.args[0] === 'compose')).toHaveLength(1);
  });
});

describe('DockerFreshness: review findings (SPEC-0084)', () => {
  const world = (): FakeWorld => ({
    containers: { core: { image: 'sha256:core', ref: 'core:latest', labels: composeLabels('core') } },
    images: [{ id: 'sha256:core', created: BUILT, tags: ['core:latest'] }],
    services: { core: CTX },
    log: `${BUILT_S + 86400}\tabc\tnew\n`,
  });

  it('overlapping refreshes share one source check (SPEC-0084 AC-8)', async () => {
    const { svc, calls } = service(world());
    const [a, b] = await Promise.all([
      svc.annotate([row('core', 'core', 'core:latest')]),
      svc.annotate([row('core', 'core', 'core:latest')]),
    ]);
    expect(calls.filter((c) => c.args[0] === 'compose')).toHaveLength(1);
    expect(a[0].sourceChange?.kind).toBe('commit');
    expect(b[0].sourceChange?.kind).toBe('commit');
  });

  it('matches a fully qualified Docker Hub reference to its short tag (SPEC-0084 AC-2)', async () => {
    const { svc } = service({
      containers: { db: { image: 'sha256:old', ref: 'docker.io/library/postgres:18.6' }, ui: { image: 'sha256:ui1', ref: 'docker.io/grafana/grafana' } },
      images: [
        { id: 'sha256:old', created: BUILT, tags: [] },
        { id: 'sha256:new', created: BUILT, tags: ['postgres:18.6'] },
        { id: 'sha256:ui1', created: BUILT, tags: ['grafana/grafana:latest'] },
      ],
    });
    const [db, ui] = await svc.annotate([row('db', 'db', 'postgres:18.6'), row('ui', 'ui', 'grafana/grafana')]);
    expect(db.newerImage).toBe(true);
    expect(ui.newerImage).toBe(false);
  });
});
