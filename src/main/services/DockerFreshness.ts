import * as fs from 'fs';
import * as path from 'path';
import type { DockerContainer } from '../../shared/types/docker';

/** CLI timeout for each freshness command, as for the other Docker commands. */
const CMD_TIMEOUT_MS = 10_000;
/** How long a compose project's source check (compose config + git) is reused (AC-8). */
const SOURCE_TTL_MS = 60_000;

type ExecFile = (
  cmd: string,
  args: string[],
  opts: Record<string, unknown>,
  cb: (err: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void,
) => unknown;

type RunResult = { ok: boolean; stdout: string };

/** What `docker inspect` tells about one container. */
interface ContainerInfo {
  imageId: string;
  ref: string;
  labels: Record<string, string>;
}

interface ImageInfo {
  created: string;
  repoTags: string[];
}

/**
 * Freshness of the image each container runs (SPEC-0084): when it was built, whether its tag now
 * points to a newer image, and whether the compose build context changed after the build.
 *
 * Read-only and failure-tolerant: a failing lookup leaves only its own fields unset and logs a
 * warning; `annotate` never throws for a CLI failure.
 */
export class DockerFreshness {
  /**
   * Source checks per compose project, with when they started. The promise is cached while it runs,
   * so overlapping refreshes share one check; failed checks are cached too.
   */
  private sourceCache = new Map<string, { at: number; states: Promise<Map<string, SourceState>> }>();

  constructor(
    private execFile: ExecFile,
    private dockerPath: string = 'docker',
    private gitPath: string = 'git',
    private now: () => number = Date.now,
    private mtime: (file: string) => Promise<number | undefined> = statMtime,
  ) {}

  /** The rows with `imageCreated`, `newerImage` and `sourceChange` added where they could be determined. */
  async annotate(containers: DockerContainer[]): Promise<DockerContainer[]> {
    if (containers.length === 0) return containers;
    const infos = await this.inspectContainers(containers.map((c) => c.id));
    if (!infos) return containers;

    const images = await this.inspectImages(infos);
    const sources = await this.sourcesByProject(infos);
    return containers.map((c) => {
      const info = infos.get(c.id);
      if (!info) return c;
      const out: DockerContainer = { ...c };
      if (images) {
        const own = images.get(info.imageId);
        if (own?.created) out.imageCreated = own.created;
        const tagId = tagImageId(images, info.ref);
        out.newerImage = tagId !== undefined && tagId !== info.imageId;
      }
      const project = composeProject(info.labels);
      const source = project && sources.get(project.key)?.get(project.service);
      const created = out.imageCreated ? Date.parse(out.imageCreated) : NaN;
      if (source && !Number.isNaN(created)) {
        if (source.commitAt !== undefined && source.commitAt > created) {
          out.sourceChange = { kind: 'commit', at: new Date(source.commitAt).toISOString(), commit: source.commit, subject: source.subject };
        } else if (source.uncommittedAt !== undefined && source.uncommittedAt > created) {
          out.sourceChange = { kind: 'uncommitted', at: new Date(source.uncommittedAt).toISOString() };
        }
      }
      return out;
    });
  }

  /** The source state of every built service, per compose project the containers belong to. */
  private async sourcesByProject(infos: Map<string, ContainerInfo>): Promise<Map<string, Map<string, SourceState>>> {
    const projects = new Map<string, ComposeProject>();
    for (const info of infos.values()) {
      const p = composeProject(info.labels);
      if (p) projects.set(p.key, p);
    }
    const now = this.now();
    const entries = [...projects.values()].map(async (p): Promise<[string, Map<string, SourceState>]> => {
      let cached = this.sourceCache.get(p.key);
      if (!cached || now - cached.at >= SOURCE_TTL_MS) {
        cached = { at: now, states: this.projectSources(p).catch(() => new Map<string, SourceState>()) };
        this.sourceCache.set(p.key, cached);
      }
      return [p.key, await cached.states];
    });
    return new Map(await Promise.all(entries));
  }

  /** `docker compose config` for the build contexts, then git for each context. Empty on failure. */
  private async projectSources(p: ComposeProject): Promise<Map<string, SourceState>> {
    const states = new Map<string, SourceState>();
    const args = ['compose', '-p', p.name, '--project-directory', p.workingDir];
    for (const file of p.configFiles) args.push('-f', file);
    args.push('config', '--format', 'json');
    const res = await this.run(this.dockerPath, args, 'compose config', p.workingDir);
    if (!res.ok) return states;
    let services: Record<string, { build?: { context?: string } }>;
    try {
      services = (JSON.parse(res.stdout) as { services?: typeof services }).services ?? {};
    } catch {
      console.warn(`[docker] freshness compose config of ${p.name} is not JSON`);
      return states;
    }
    // The build contexts are checked in parallel, so one slow repository does not add up per service.
    await Promise.all(
      Object.entries(services).map(async ([name, svc]) => {
        const context = svc.build?.context;
        if (!context) return;
        const state = await this.contextState(context);
        if (state) states.set(name, state);
      }),
    );
    return states;
  }

  /** The latest commit touching a build context, and its newest uncommitted file's modification time. */
  private async contextState(context: string): Promise<SourceState | undefined> {
    const log = await this.run(this.gitPath, ['-C', context, 'log', '-1', '--format=%ct%x09%h%x09%s', '--', '.'], 'git log');
    if (!log.ok) return undefined;
    const state: SourceState = {};
    const [ct, hash, ...subject] = log.stdout.trim().split('\t');
    if (ct && /^\d+$/.test(ct)) {
      state.commitAt = Number(ct) * 1000;
      state.commit = hash;
      state.subject = subject.join('\t');
    }
    const status = await this.run(this.gitPath, ['-C', context, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.'], 'git status');
    const files = status.ok ? porcelainPaths(status.stdout) : [];
    if (files.length > 0) {
      const top = await this.run(this.gitPath, ['-C', context, 'rev-parse', '--show-toplevel'], 'git rev-parse');
      const root = top.stdout.trim();
      if (top.ok && root) {
        for (const file of files) {
          const m = await this.mtime(path.join(root, file));
          if (m !== undefined && (state.uncommittedAt === undefined || m > state.uncommittedAt)) state.uncommittedAt = m;
        }
      }
    }
    return state;
  }

  /** `docker inspect <ids>`: image id, image reference and labels per container id (as `docker ps` printed it). */
  private async inspectContainers(ids: string[]): Promise<Map<string, ContainerInfo> | undefined> {
    const res = await this.run(this.dockerPath, ['inspect', ...ids], 'inspect');
    const items = parseJsonArray(res.stdout);
    if (!items) return undefined;
    const byId = new Map<string, ContainerInfo>();
    for (const item of items) {
      const fullId = String(item.Id ?? '');
      const config = (item.Config ?? {}) as Record<string, unknown>;
      const info: ContainerInfo = {
        imageId: String(item.Image ?? ''),
        ref: String(config.Image ?? ''),
        labels: (config.Labels ?? {}) as Record<string, string>,
      };
      // `docker ps` gives short ids; match them as prefixes of the full id.
      const id = ids.find((short) => fullId.startsWith(short));
      if (id) byId.set(id, info);
    }
    return byId;
  }

  /** `docker image inspect` of every container's image id and reference, keyed by image id. */
  private async inspectImages(infos: Map<string, ContainerInfo>): Promise<Map<string, ImageInfo> | undefined> {
    const wanted = [...new Set([...infos.values()].flatMap((i) => [i.imageId, ...(isTagRef(i.ref) ? [normaliseRef(i.ref)] : [])]))]
      .filter(Boolean);
    if (wanted.length === 0) return undefined;
    // A missing reference exits non-zero but still prints the images it found.
    const res = await this.run(this.dockerPath, ['image', 'inspect', ...wanted], 'image inspect');
    const items = parseJsonArray(res.stdout);
    if (!items) return undefined;
    const byId = new Map<string, ImageInfo>();
    for (const item of items) {
      byId.set(String(item.Id ?? ''), {
        created: typeof item.Created === 'string' ? item.Created : '',
        repoTags: Array.isArray(item.RepoTags) ? (item.RepoTags as string[]) : [],
      });
    }
    return byId;
  }

  private run(cmd: string, args: string[], what: string, cwd?: string): Promise<RunResult> {
    return new Promise((resolve) => {
      const opts: Record<string, unknown> = { timeout: CMD_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, ...(cwd ? { cwd } : {}) };
      this.execFile(cmd, args, opts, (err, stdout) => {
        if (err && !stdout?.trim()) console.warn(`[docker] freshness ${what} failed: ${err.message}`);
        resolve({ ok: !err, stdout: stdout ?? '' });
      });
    });
  }
}

/** A compose project a container belongs to, from its `com.docker.compose.*` labels. */
interface ComposeProject {
  key: string;
  name: string;
  workingDir: string;
  configFiles: string[];
  service: string;
}

/** A build context's latest commit and newest uncommitted change, in epoch milliseconds. */
interface SourceState {
  commitAt?: number;
  commit?: string;
  subject?: string;
  uncommittedAt?: number;
}

function composeProject(labels: Record<string, string>): ComposeProject | undefined {
  const name = labels['com.docker.compose.project'];
  const workingDir = labels['com.docker.compose.project.working_dir'];
  const service = labels['com.docker.compose.service'];
  if (!name || !workingDir || !service) return undefined;
  const configFiles = (labels['com.docker.compose.project.config_files'] ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  return { key: `${name}|${workingDir}`, name, workingDir, configFiles, service };
}

/** Paths from `git status --porcelain=v1 -z` (relative to the repository top); a rename's original path is skipped. */
function porcelainPaths(out: string): string[] {
  const tokens = out.split('\0');
  const paths: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const entry = tokens[i];
    if (entry.length < 4) continue;
    const xy = entry.slice(0, 2);
    paths.push(entry.slice(3));
    if (xy.includes('R') || xy.includes('C')) i++; // the next token is the original path
  }
  return paths;
}

/** A reference that names a tag (not a digest or a bare image id). */
function isTagRef(ref: string): boolean {
  return !!ref && !ref.includes('@') && !ref.startsWith('sha256:');
}

/** `core` → `core:latest`; `host:5000/core` → `host:5000/core:latest`; tagged references unchanged. */
function normaliseRef(ref: string): string {
  // Docker Hub's full names (`docker.io/library/postgres`, `docker.io/grafana/grafana`) are listed short in RepoTags.
  const short = ref.replace(/^docker\.io\/library\//, '').replace(/^docker\.io\//, '');
  const lastSegment = short.slice(short.lastIndexOf('/') + 1);
  return lastSegment.includes(':') ? short : `${short}:latest`;
}

/** The id the tag reference resolves to now, if the daemon has an image with that tag. */
function tagImageId(images: Map<string, ImageInfo>, ref: string): string | undefined {
  if (!isTagRef(ref)) return undefined;
  const tag = normaliseRef(ref);
  for (const [id, img] of images) if (img.repoTags.some((t) => normaliseRef(t) === tag)) return id;
  return undefined;
}

function parseJsonArray(text: string): Record<string, unknown>[] | undefined {
  if (!text.trim()) return undefined;
  try {
    const parsed = JSON.parse(text) as unknown;
    return Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : undefined;
  } catch {
    return undefined;
  }
}

async function statMtime(file: string): Promise<number | undefined> {
  try {
    return (await fs.promises.stat(file)).mtimeMs;
  } catch {
    return undefined;
  }
}
