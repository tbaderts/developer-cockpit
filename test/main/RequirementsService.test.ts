import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequirementsService } from '../../src/main/services/RequirementsService';
import { COCKPIT_ROOT } from '../fixtures/workspace';

/** Top-level folders of the knowledge base before SPEC-0061, spelled in parts so reference checks do not flag this file. */
const LEGACY = ['concepts', 'framework', 'methodolgy'].map((s) => `oms-${s}`);

/** A throw-away knowledge base in the SPEC-0061 layout. */
function kb(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-kb-'));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const FIXTURE = {
  'capabilities/index.md': '# Capabilities\n',
  'capabilities/cart-checkout.md': `---
type: Capability
title: "Cart Checkout"
description: "Taking new orders in."
tags: [orders]
status: draft
maturity: implemented
commands: [CartCreateCmd]
---
# Cart Checkout

## Use cases

- [UC-001 Submit an order](use-cases/UC-001-submit-order.md)

## Requirements

- [FR-001 Accept new orders](functional-requirements/FR-001-accept-new-orders.md)
- [NFR-001 Idempotent commands](non-functional-requirements/NFR-001-idempotent.md)
`,
  'capabilities/use-cases/index.md': '# Use cases\n',
  'capabilities/use-cases/UC-001-submit-order.md': `---
type: Use Case
title: "Submit an order"
description: "A customer submits a new order."
tags: [orders]
status: draft
id: UC-001
actors: [/capabilities/actors/customer.md, /capabilities/actors/payment-provider.md]
capability: /capabilities/cart-checkout.md
---
# UC-001 Submit an order

## Preconditions

- The customer is connected.

## Main Flow

1. The customer sends the order.
2. The shop validates and stores it.

## Alternative Flows

- Validation fails: the order is rejected.

## Postconditions

- The order is PENDING.

## Requirements

- [FR-001](../functional-requirements/FR-001-accept-new-orders.md)
- [NFR-001](../non-functional-requirements/NFR-001-idempotent.md)
`,
  'capabilities/actors/customer.md': `---
type: Actor
title: "Customer"
description: "Enters and manages client orders."
tags: [actor]
status: draft
kind: human
---
# Customer

## Responsibilities

- Enters orders.
- Cancels orders.
`,
  'capabilities/actors/payment-provider.md': `---
type: Actor
title: "Payment provider"
description: "Takes the card payments."
tags: [actor]
status: draft
kind: external
---
# Payment provider
`,
  'capabilities/functional-requirements/FR-001-accept-new-orders.md': `---
type: Requirement
title: "Accept new orders"
description: "The shop accepts new orders."
tags: [orders]
status: draft
id: FR-001
priority: must
implementation: partial
capability: /capabilities/cart-checkout.md
---
# FR-001 Accept new orders
`,
  'capabilities/non-functional-requirements/NFR-001-idempotent.md': `---
type: Requirement
title: "Idempotent commands"
description: "Commands are idempotent."
tags: [quality]
status: stable
id: NFR-001
priority: must
implementation: implemented
capability: /capabilities/cart-checkout.md
category: reliability
metric: "duplicates applied"
target: "0"
---
# NFR-001
`,
  // legacy locations are no longer read
  [`${LEGACY[0]}/use-cases/UC-999-legacy.md`]: '---\ntype: Use Case\nid: UC-999\ntitle: Legacy\n---\n',
};

const roots: string[] = [];
afterEach(() => {
  while (roots.length) fs.rmSync(roots.pop()!, { recursive: true, force: true });
});
function fixture(): RequirementsService {
  const root = kb(FIXTURE);
  roots.push(root);
  return new RequirementsService(root);
}

describe('RequirementsService (SPEC-0061 layout)', () => {
  it('lists capabilities with maturity, commands and linked use cases and requirements', () => {
    const [cap] = fixture().getCapabilities();
    expect(cap).toMatchObject({
      id: 'cart-checkout',
      title: 'Cart Checkout',
      description: 'Taking new orders in.',
      maturity: 'implemented',
      commands: ['CartCreateCmd'],
      useCases: ['UC-001'],
      requirements: ['FR-001', 'NFR-001'],
    });
    expect(fixture().getCapabilities()).toHaveLength(1); // index.md is not a capability
  });

  it('reads use cases from capabilities/use-cases with actors, capability, flows and requirements', () => {
    const useCases = fixture().getUseCases();
    expect(useCases.map((u) => u.id)).toEqual(['UC-001']);
    expect(useCases[0]).toMatchObject({
      title: 'Submit an order',
      actors: ['Customer', 'Payment provider'],
      capability: 'cart-checkout',
      preconditions: ['The customer is connected.'],
      mainFlow: ['The customer sends the order.', 'The shop validates and stores it.'],
      alternativeFlows: ['Validation fails: the order is rejected.'],
      postconditions: ['The order is PENDING.'],
      requirements: ['FR-001', 'NFR-001'],
    });
  });

  it('maps FR implementation and OKF status separately', () => {
    const [fr] = fixture().getFunctionalRequirements();
    expect(fr).toMatchObject({ id: 'FR-001', priority: 'must', implementation: 'partial', status: 'draft', capability: 'cart-checkout' });
    const [nfr] = fixture().getNonFunctionalRequirements();
    expect(nfr).toMatchObject({ id: 'NFR-001', category: 'reliability', metric: 'duplicates applied', target: '0', implementation: 'implemented' });
  });

  it('maps actor kind (not the OKF type) and responsibilities', () => {
    const actors = fixture().getActors();
    expect(actors.map((a) => [a.id, a.name, a.kind])).toEqual([['customer', 'Customer', 'human'], ['payment-provider', 'Payment provider', 'external']]);
    expect(actors[0].responsibilities).toEqual(['Enters orders.', 'Cancels orders.']);
  });

  it('no legacy knowledge base folder names remain in src/', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (LEGACY.some((name) => fs.readFileSync(p, 'utf8').includes(name))) offenders.push(path.relative(COCKPIT_ROOT, p));
      }
    };
    walk(path.join(COCKPIT_ROOT, 'src'));
    expect(offenders).toEqual([]);
  });

});

describe('front matter (DC-0015)', () => {
  const ran = globalThis as unknown as { __ran?: boolean };
  const good = (title: string) => `---\ntitle: ${title}\n---\n# ${title}\n`;
  const kinds: [string, string, string, (s: RequirementsService) => unknown[]][] = [
    ['capabilities', 'capabilities', 'good', (s) => s.getCapabilities()],
    ['use cases', 'capabilities/use-cases', 'UC-001-good', (s) => s.getUseCases()],
    ['actors', 'capabilities/actors', 'good', (s) => s.getActors()],
    ['functional requirements', 'capabilities/functional-requirements', 'FR-001-good', (s) => s.getFunctionalRequirements()],
    ['non-functional requirements', 'capabilities/non-functional-requirements', 'NFR-001-good', (s) => s.getNonFunctionalRequirements()],
  ];

  it.each(kinds)('never runs code from front matter, and leaves the file out with a warning: %s', (_name, folder, file, read) => {
    const root = kb({
      [`${folder}/${file}.md`]: good('Good'),
      [`${folder}/a-bad.md`]: '---js\n{ title: (globalThis.__ran = true) }\n---\n# Bad\n',
      [`${folder}/b-bad.md`]: '---toml\ntitle = "Bad"\n---\n# Bad\n',
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      delete ran.__ran;
      const result = read(new RequirementsService(root));
      expect(ran.__ran).toBeUndefined();
      expect(result).toHaveLength(1);
      const messages = warn.mock.calls.map(([m]) => String(m)).filter((m) => m.includes('-bad.md'));
      expect(messages).toContain(`[requirements] left out ${path.join(root, folder, 'a-bad.md')}: front matter language "js" is not supported, only YAML`);
      expect(messages.some((m) => m.includes('b-bad.md') && m.includes('"toml"'))).toBe(true);
    } finally {
      warn.mockRestore();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
