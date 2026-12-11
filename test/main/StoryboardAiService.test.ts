import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SdkAdapter, isConfigured, type AiAdapter, type AiRequest } from '../../src/main/storyboards/ai/AiAdapter';
import { StoryboardAiService, MAX_CONTEXT_CHARS, aiAvailable } from '../../src/main/storyboards/StoryboardAiService';
import { StoryboardService } from '../../src/main/storyboards/StoryboardService';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';
import { DEFAULT_STORYBOARDS_CONFIG, type LinkIndex } from '../../src/shared/types/storyboards';
import { COCKPIT_ROOT } from '../fixtures/workspace';
import { createStoryboardWorkspace, type StoryboardWorkspace } from '../fixtures/storyboards';

const ID = 'place-order-mobile';
const index: LinkIndex = {
  api: ['shop-checkout-api#executeCommand', 'shop-checkout-api#CartCreateCmd'],
  events: ['CartMessage', 'Execution'],
  states: ['NEW -> PENDING', 'PENDING -> PAID', 'PAID -> REFUNDED'],
  requirements: ['FR-001', 'FR-011'],
};

class FakeAdapter implements AiAdapter {
  requests: AiRequest[] = [];
  constructor(private reply: string) {}
  async complete(req: AiRequest): Promise<string> {
    this.requests.push(req);
    return this.reply;
  }
}

function setup(reply: string, extract: (ref: string) => string | null = () => null) {
  const ws = createStoryboardWorkspace();
  ws.writeExample();
  const svc = new StoryboardService({ workspaceRoot: ws.root, kbPath: path.join(ws.root, 'knowledge-base'), config: DEFAULT_STORYBOARDS_CONFIG, linkIndex: { get: () => index } });
  svc.scan();
  const adapter = new FakeAdapter(reply);
  const ai = new StoryboardAiService({ adapter, storyboards: svc, linkIndex: { get: () => index }, extract });
  return { ws, svc, adapter, ai };
}

describe('StoryboardAiService', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('suggestLinks keeps only values that exist in the link index', async () => {
    let ai: StoryboardAiService;
    ({ ws, ai } = setup('Here you go:\n```json\n{"api":["shop-checkout-api#CartCreateCmd","shop-checkout-api#inventedOp"],"events":["CartMessage","MadeUpEvent"],"states":["NEW -> PENDING","NEW -> MOON"],"requirements":["FR-011","FR-999"]}\n```'));
    const r = await ai.assist('suggestLinks', ID, 'request-payment');
    expect(r).toEqual({
      ok: true,
      proposal: { kind: 'suggestLinks', links: { api: ['shop-checkout-api#CartCreateCmd'], events: ['CartMessage'], states: ['NEW -> PENDING'], requirements: ['FR-011'] } },
    });
  });

  it('bounds the prompt and sends only what the assist needs', async () => {
    let ai: StoryboardAiService;
    let adapter: FakeAdapter;
    ({ ws, ai, adapter } = setup('## What happens\n\nx\n', () => 'requirement text '.repeat(5000)));
    await ai.assist('draftProse', ID, 'request-payment');
    const req = adapter.requests[0];
    expect(req.user.length).toBeLessThanOrEqual(MAX_CONTEXT_CHARS);
    expect(req.user).toContain('Request payment');
    expect(req.user).toContain('Shop');
    expect(req.user).toContain('FR-001');
    expect(req.user).not.toContain(ws.root);
    expect(req.user).not.toContain('knowledge-base/storyboards');
    // extracts are cut to 2000 characters each
    const extract = req.user.split('requirement text').length - 1;
    expect(extract).toBeLessThanOrEqual(Math.ceil(2000 / 'requirement text '.length) + 1);
  });

  it('draftProse returns Markdown as a proposal and writes nothing', async () => {
    let ai: StoryboardAiService;
    ({ ws, ai } = setup('```markdown\n## What happens\n\nOMS submits.\n\n## Business rules\n\n- One.\n\n## Notes\n\n- None.\n```'));
    const before = fs.readFileSync(path.join(ws.storyboards, 'retail', ID, 'steps', 'request-payment.md'), 'utf8');
    const r = await ai.assist('draftProse', ID, 'request-payment');
    expect(r).toMatchObject({ ok: true, proposal: { kind: 'draftProse', markdown: expect.stringMatching(/^## What happens/) } });
    expect(fs.readFileSync(path.join(ws.storyboards, 'retail', ID, 'steps', 'request-payment.md'), 'utf8')).toBe(before);
  });

  it('reviewExtensions drops malformed suggestions and backward jumps', async () => {
    let ai: StoryboardAiService;
    ({ ws, ai } = setup(JSON.stringify([
      { when: 'Cart expired', then: 'Refill cart', continueAt: { kind: 'stay' } },
      { when: 'Payment provider down', then: 'Retry later', continueAt: { kind: 'step', step: 'fill-cart' } },
      { when: 'No funds', then: 'Stop', continueAt: { kind: 'end' } },
      { when: 'Missing then' },
      'not even an object',
    ])));
    const r = await ai.assist('reviewExtensions', ID, 'confirm-cart');
    expect(r).toEqual({
      ok: true,
      proposal: {
        kind: 'reviewExtensions',
        extensions: [
          { when: 'Cart expired', then: 'Refill cart', continueAt: { kind: 'stay' } },
          { when: 'No funds', then: 'Stop', continueAt: { kind: 'end' } },
        ],
      },
    });
  });

  it('refuses unknown storyboards and steps, and reports adapter failures', async () => {
    let ai: StoryboardAiService;
    let svc: StoryboardService;
    ({ ws, ai, svc } = setup('{}'));
    expect(await ai.assist('suggestLinks', 'nope', 'x')).toMatchObject({ ok: false, code: 'not-found' });
    expect(await ai.assist('suggestLinks', ID, 'ghost')).toMatchObject({ ok: false, code: 'not-found' });
    expect(await ai.assist('bogus' as never, ID, 'request-payment')).toMatchObject({ ok: false, code: 'invalid' });
    const failing = new StoryboardAiService({ adapter: { complete: async () => { throw new Error('boom'); } }, storyboards: svc, linkIndex: { get: () => index }, extract: () => null });
    expect(await failing.assist('suggestLinks', ID, 'request-payment')).toMatchObject({ ok: false, code: 'invalid', message: expect.stringContaining('boom') });
  });

  it('is unavailable without the API key; available for anthropic, openai, and local (base URL)', () => {
    // anthropic: needs the key
    expect(aiAvailable(DEFAULT_CONFIG.ai, {})).toBe(false);
    expect(aiAvailable(DEFAULT_CONFIG.ai, { ANTHROPIC_API_KEY: '' })).toBe(false);
    expect(aiAvailable(DEFAULT_CONFIG.ai, { ANTHROPIC_API_KEY: 'k' })).toBe(true);
    // openai: needs its own key (the default apiKeyEnvVar is ANTHROPIC_API_KEY, so use OPENAI_API_KEY)
    expect(aiAvailable({ ...DEFAULT_CONFIG.ai, provider: 'openai', apiKeyEnvVar: 'OPENAI_API_KEY' }, { ANTHROPIC_API_KEY: 'k' })).toBe(false);
    expect(aiAvailable({ ...DEFAULT_CONFIG.ai, provider: 'openai', apiKeyEnvVar: 'OPENAI_API_KEY' }, { OPENAI_API_KEY: 'k' })).toBe(true);
    // local: needs a base URL, no key required
    expect(aiAvailable({ ...DEFAULT_CONFIG.ai, provider: 'local', baseUrl: '' }, { ANTHROPIC_API_KEY: 'k' })).toBe(false);
    expect(aiAvailable({ ...DEFAULT_CONFIG.ai, provider: 'local', baseUrl: 'http://localhost:11434/v1' }, {})).toBe(true);
  });

  it('has no file-system dependency: the service and adapter never import fs', () => {
    for (const file of ['src/main/storyboards/StoryboardAiService.ts', 'src/main/storyboards/ai/AiAdapter.ts']) {
      const source = fs.readFileSync(path.join(COCKPIT_ROOT, file), 'utf8');
      expect(source).not.toMatch(/from ['"](node:)?fs['"]|require\(['"](node:)?fs['"]\)/);
    }
  });
});

// The SdkAdapter resolves the model through the shared adapter factory (forConfig) and makes
// exactly one provider call for a one-shot. We stub the provider factory to return a scripted
// model so the test is deterministic and hits no network.
vi.mock('../../src/main/ai/adapters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/main/ai/adapters')>();
  return { ...actual, forConfig: vi.fn(actual.forConfig) };
});
import { forConfig } from '../../src/main/ai/adapters';

describe('SdkAdapter (D5 re-route)', () => {
  function scriptedModel(text: string) {
    return {
      specificationVersion: 'v4', provider: 'fake', modelId: 'm', supportedUrls: {},
      doGenerate: async () => ({
        content: [{ type: 'text' as const, text }],
        finishReason: 'stop' as const,
        usage: { inputTokens: 10, outputTokens: 5 },
      }),
      doStream: async () => ({
        stream: new ReadableStream({
          start(c) {
            c.enqueue({ type: 'text-start', id: 't1' });
            c.enqueue({ type: 'text-delta', id: 't1', delta: text });
            c.enqueue({ type: 'text-end', id: 't1' });
            c.enqueue({ type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage: { inputTokens: { total: 10 }, outputTokens: { total: 5, text: 5, reasoning: 0 } } });
            c.close();
          },
        }),
      }),
    } as unknown as import('ai').LanguageModel;
  }

  it('resolves the provider through forConfig and makes one provider call', async () => {
    vi.mocked(forConfig).mockReturnValue(scriptedModel('hello from the SDK'));
    const adapter = new SdkAdapter(DEFAULT_CONFIG.ai, { ANTHROPIC_API_KEY: 'secret' });
    const reply = await adapter.complete({ system: 's', user: 'u', maxTokens: 100 });
    expect(reply).toBe('hello from the SDK');
    expect(forConfig).toHaveBeenCalledTimes(1);
  });

  it('throws when the provider is not configured', async () => {
    vi.mocked(forConfig).mockReturnValue(null);
    const adapter = new SdkAdapter(DEFAULT_CONFIG.ai, {});
    await expect(adapter.complete({ system: 's', user: 'u', maxTokens: 10 })).rejects.toThrow(/not configured/);
  });
});
