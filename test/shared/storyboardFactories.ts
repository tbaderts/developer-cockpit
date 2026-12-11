import type { Extension, Illustration, Lane, Step, StoryboardDetail } from '../../src/shared/types/storyboards';

/** Builders for in-memory storyboards used by the pure-logic and renderer tests. */
export const lanes: Lane[] = [
  { id: 'customer', label: 'Customer', kind: 'actor' },
  { id: 'app', label: 'Mobile App', kind: 'channel' },
  { id: 'shop', label: 'Shop', kind: 'system' },
  { id: 'payments', label: 'Payment provider', kind: 'external' },
];

export function illustration(src: string, missing = false): Illustration {
  return { src, url: `storyboard-asset://s/${src}`, missing, editable: src.endsWith('.excalidraw.svg') };
}

export function ext(id: string, overrides: Partial<Extension> = {}): Extension {
  return { id, label: '', when: `when ${id}`, then: `then ${id}`, continueAt: { kind: 'end' }, illustrations: [], in: [], out: [], ...overrides };
}

export function step(id: string, index: number, overrides: Partial<Step> = {}): Step {
  return {
    id,
    index,
    title: id.replace(/-/g, ' '),
    kind: 'system',
    illustrations: [],
    links: { api: [], events: [], states: [], requirements: [] },
    in: [],
    out: [],
    extensions: [],
    body: '## What happens\n\nSomething happens.\n',
    headings: [],
    revision: `r-${id}`,
    sourcePath: `steps/${id}.md`,
    readable: true,
    ...overrides,
  };
}

export function story(steps: Step[], overrides: Partial<StoryboardDetail> = {}): StoryboardDetail {
  return {
    id: 'place-order-mobile',
    title: 'Place an order via mobile app',
    description: '',
    domain: 'retail',
    status: 'draft',
    tags: [],
    sourcePath: 'knowledge-base/storyboards/retail/place-order-mobile',
    modified: 0,
    stepCount: steps.length,
    stepTitles: steps.map((s) => s.title),
    thumbnails: steps.map(() => null),
    trust: 'unevidenced',
    drift: 'none',
    hasCard: false,
    brokenEvidence: false,
    lanes,
    steps,
    body: '## Summary\n\nA story.\n',
    headings: [],
    revision: 'r-story',
    evidence: null,
    problems: [],
    orphanSteps: [],
    ...overrides,
  };
}
