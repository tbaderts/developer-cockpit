/**
 * REST Client variables in `.http` templates (SPEC-0008): the file's `@name = value` variables,
 * the system variables `{{$guid}}`, `{{$timestamp}}`, `{{$datetime iso8601}}` and
 * `{{$randomInt min max}}`, and request variables `{{name.response.body.path}}` /
 * `{{name.response.headers.Name}}` from the last response of the template `# @name name`.
 */

const VARIABLE = /\{\{\s*([^{}]*?)\s*\}\}/g;
const REQUEST_VARIABLE = /^([\w-]+)\.response\.(body|headers)(?:\.(.+))?$/;

/** The last response of a named template request, as request variables read it. */
export interface NamedResponse {
  body: unknown;
  headers: Record<string, string>;
}

export interface ResolveContext {
  /** The template file's `@name = value` variables. */
  variables: Record<string, string>;
  /** The last response per `# @name`, for request variables. */
  responses?: Record<string, NamedResponse>;
  now: () => Date;
  uuid: () => string;
  random: () => number;
}

export const liveContext = (variables: Record<string, string>, responses: Record<string, NamedResponse> = {}): ResolveContext => ({
  variables,
  responses,
  now: () => new Date(),
  uuid: () => crypto.randomUUID(),
  random: Math.random,
});

const MAX_DEPTH = 5;

/** `a.b[0].c`, with an optional leading `$.` (JSONPath); undefined when any step is missing. */
function select(value: unknown, path: string): unknown {
  const steps = path.replace(/^\$\.?/, '').match(/[^.[\]]+/g) ?? [];
  let v = value;
  for (const step of steps) {
    if (v === null || typeof v !== 'object' || !Object.prototype.hasOwnProperty.call(v, step)) return undefined;
    v = (v as Record<string, unknown>)[step];
  }
  return v;
}

const asText = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** The value of a request variable, or undefined when its request was not sent or lacks the path. */
function requestVariable(expr: string, responses: Record<string, NamedResponse>): string | undefined {
  const m = REQUEST_VARIABLE.exec(expr);
  const res = m && Object.prototype.hasOwnProperty.call(responses, m[1]) ? responses[m[1]] : undefined;
  if (!m || !res) return undefined;
  const [, , part, path] = m;
  if (part === 'headers') {
    const key = Object.keys(res.headers).find((k) => k.toLowerCase() === path?.toLowerCase());
    return key === undefined ? undefined : res.headers[key];
  }
  if (!path || path === '*') return res.body === null || res.body === undefined ? undefined : asText(res.body);
  const v = select(res.body, path);
  return v === undefined || v === null ? undefined : asText(v);
}

/** The names of the requests whose responses the given unresolved variables need. */
export function unsentRequests(unresolved: string[]): string[] {
  return [...new Set(unresolved.map((u) => REQUEST_VARIABLE.exec(u)?.[1]).filter((n): n is string => !!n))];
}

/** Replaces REST Client variables; anything it cannot resolve is left in place and named once. */
export function resolveVariables(text: string, ctx: ResolveContext): { text: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const miss = (name: string, raw: string) => {
    if (!unresolved.includes(name)) unresolved.push(name);
    return raw;
  };

  const resolve = (input: string, depth: number): string =>
    input.replace(VARIABLE, (raw, expr: string) => {
      const [fn, ...args] = expr.split(/\s+/);
      if (fn.startsWith('$')) {
        switch (fn) {
          case '$guid':
            return ctx.uuid();
          case '$timestamp':
            return String(Math.floor(ctx.now().getTime() / 1000));
          case '$datetime':
            return args.length === 1 && args[0] === 'iso8601' ? ctx.now().toISOString() : miss(expr, raw);
          case '$randomInt': {
            const [min, max] = args.map(Number);
            if (args.length !== 2 || !Number.isInteger(min) || !Number.isInteger(max) || max <= min) return miss(expr, raw);
            return String(min + Math.floor(ctx.random() * (max - min)));
          }
          default:
            return miss(expr, raw);
        }
      }
      if (Object.prototype.hasOwnProperty.call(ctx.variables, expr)) {
        if (depth >= MAX_DEPTH) return miss(expr, raw);
        const before = unresolved.length;
        const value = resolve(ctx.variables[expr], depth + 1);
        // A variable whose value cannot be resolved is reported under its own name.
        if (unresolved.length > before) {
          unresolved.splice(before);
          return miss(expr, raw);
        }
        return value;
      }
      const fromResponse = requestVariable(expr, ctx.responses ?? {});
      if (fromResponse !== undefined) return fromResponse;
      return miss(expr, raw);
    });

  return { text: resolve(text, 0), unresolved };
}

/**
 * Replaces the file variables a text uses that the target file does not declare with their values,
 * so the request still resolves once saved there. System variables stay, to stay fresh per send.
 */
export function inlineFileVariables(text: string, variables: Record<string, string>, declared: Record<string, string>): string {
  const inline = (t: string, depth: number): string =>
    t.replace(VARIABLE, (raw, name: string) => {
      if (depth >= MAX_DEPTH || name in declared || !Object.prototype.hasOwnProperty.call(variables, name)) return raw;
      return inline(variables[name], depth + 1);
    });
  return inline(text, 0);
}
