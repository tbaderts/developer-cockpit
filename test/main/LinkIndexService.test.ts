import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { LinkIndexService } from '../../src/main/storyboards/LinkIndexService';
import { createStoryboardWorkspace, md, type StoryboardWorkspace } from '../fixtures/storyboards';

const CMD_API = `openapi: 3.0.3
paths:
  /execute:
    post:
      operationId: executeCommand
  /ping:
    get:
      operationId: ping
components:
  schemas:
    Command:
      discriminator:
        propertyName: type
        mapping:
          CartCreateCmd: '#/components/schemas/CartCreateCmd'
          CartCheckoutCmd: '#/components/schemas/CartCheckoutCmd'
`;

const CART_STATE = `# Cart states

\`\`\`mermaid
stateDiagram-v2
  SHIPPED --> CLOSED
  [*] --> NEW
  NEW --> PENDING: CartCreateCmd
  PENDING --> PAID: CartCheckoutCmd
\`\`\`
`;

function writeSources(ws: StoryboardWorkspace) {
  ws.write({
    'shop-contracts/src/main/openapi/shop-checkout-api.yml': CMD_API,
    'shop-contracts/src/main/openapi/shop-catalog-api.yaml': 'paths:\n  /orders:\n    get:\n      operationId: searchOrders\n',
    'shop-contracts/src/main/openapi/broken.yml': 'paths: [unclosed',
    'shop-contracts/src/main/avro/CartMessage.avsc': JSON.stringify({ type: 'record', name: 'CartMessage', fields: [] }),
    'shop-contracts/src/main/avro/Currency.avsc': JSON.stringify({ type: 'enum', name: 'Currency', symbols: ['EUR'] }),
    'shop-contracts/src/main/avro/Pair.avsc': JSON.stringify([{ type: 'record', name: 'Left', fields: [] }, { type: 'record', name: 'Right', fields: [] }]),
    'knowledge-base/domain/model/cart-state.md': CART_STATE,
    'knowledge-base/capabilities/functional-requirements/FR-001-accept.md': md({ id: 'FR-001', title: 'Accept' }),
    'knowledge-base/capabilities/functional-requirements/FR-002-no-front-matter-id.md': md({ title: 'No id' }),
    'knowledge-base/capabilities/non-functional-requirements/NFR-001-idempotent.md': md({ id: 'NFR-001', title: 'Idempotent' }),
    'knowledge-base/capabilities/functional-requirements/index.md': '# Index\n',
  });
}

function service(ws: StoryboardWorkspace) {
  return new LinkIndexService({
    workspaceRoot: ws.root,
    kbPath: path.join(ws.root, 'knowledge-base'),
    openApiPaths: ['shop-contracts/src/main/openapi'],
    avroPaths: ['shop-contracts/src/main/avro'],
    stateDiagramDoc: 'domain/model/cart-state.md',
  });
}

describe('LinkIndexService', () => {
  let ws: StoryboardWorkspace;
  afterEach(() => ws?.cleanup());

  it('indexes operation ids, command types, avro records, state transitions and requirement ids', () => {
    ws = createStoryboardWorkspace();
    writeSources(ws);
    expect(service(ws).get()).toEqual({
      api: ['shop-catalog-api#searchOrders', 'shop-checkout-api#CartCheckoutCmd', 'shop-checkout-api#CartCreateCmd', 'shop-checkout-api#executeCommand', 'shop-checkout-api#ping'],
      events: ['CartMessage', 'Left', 'Right'],
      states: ['NEW -> PENDING', 'PENDING -> PAID', 'SHIPPED -> CLOSED'],
      requirements: ['FR-001', 'FR-002', 'NFR-001'],
    });
  });

  it('caches until invalidated, and knows which paths invalidate it', () => {
    ws = createStoryboardWorkspace();
    writeSources(ws);
    const svc = service(ws);
    const first = svc.get();
    ws.write({ 'knowledge-base/capabilities/functional-requirements/FR-003-new.md': md({ id: 'FR-003', title: 'New' }) });
    expect(svc.get()).toBe(first);
    expect(svc.isSource(path.join(ws.root, 'knowledge-base/capabilities/functional-requirements/FR-003-new.md'))).toBe(true);
    expect(svc.isSource(path.join(ws.root, 'shop-contracts/src/main/avro/X.avsc'))).toBe(true);
    expect(svc.isSource(path.join(ws.root, 'knowledge-base/domain/model/cart-state.md'))).toBe(true);
    expect(svc.isSource(path.join(ws.root, 'knowledge-base/domain/model/order.md'))).toBe(false);
    svc.invalidate();
    expect(svc.get().requirements).toContain('FR-003');
  });

  it('returns empty categories when sources are absent', () => {
    ws = createStoryboardWorkspace();
    expect(service(ws).get()).toEqual({ api: [], events: [], states: [], requirements: [] });
  });

  it('checks no state transitions when no state-diagram document is configured', () => {
    ws = createStoryboardWorkspace();
    ws.write({ 'knowledge-base/domain/model/cart-state.md': CART_STATE });
    const svc = new LinkIndexService({ workspaceRoot: ws.root, kbPath: path.join(ws.root, 'knowledge-base'), openApiPaths: [], avroPaths: [] });
    expect(svc.get().states).toEqual([]);
    expect(svc.isSource(path.join(ws.root, 'knowledge-base/domain/model/cart-state.md'))).toBe(false);
  });
});
