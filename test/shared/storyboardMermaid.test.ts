import { describe, expect, it } from 'vitest';
import { sanitizeMermaid, toMermaid } from '../../src/shared/storyboards/mermaid';
import { ext, step, story } from './storyboardFactories';

const example = story([
  step('fill-cart', 0, { title: 'Fill cart', kind: 'user', from: 'customer', to: 'app' }),
  step('confirm-cart', 1, { title: 'Confirm cart', kind: 'user', from: 'customer', to: 'app' }),
  step('request-payment', 2, {
    title: 'Request payment', from: 'shop', to: 'payments',
    extensions: [ext('payment-declined', { when: 'The payment provider declines the payment', then: 'The shop records the rejection.', continueAt: { kind: 'end' } })],
  }),
  step('paid', 3, { title: 'Payment confirmed', kind: 'external', from: 'payments', to: 'shop' }),
]);

describe('toMermaid', () => {
  it('declares participants in lane order, actor only for actor lanes', () => {
    const lines = toMermaid(example).split('\n');
    expect(lines.slice(0, 5)).toEqual([
      'sequenceDiagram',
      '  actor customer as Customer',
      '  participant app as Mobile App',
      '  participant shop as Shop',
      '  participant payments as Payment provider',
    ]);
  });

  it('emits numbered messages in step order, with a response arrow for external steps', () => {
    const messages = toMermaid(example).split('\n').filter((l) => l.includes('>>'));
    expect(messages).toEqual([
      '  customer->>app: 1. Fill cart',
      '  customer->>app: 2. Confirm cart',
      '  shop->>payments: 3. Request payment',
      '  payments-->>shop: 4. Payment confirmed',
    ]);
  });

  it('turns steps without a full hand-off into notes instead of dropping them', () => {
    const s = story([step('a', 0, { title: 'Only from', from: 'shop' }), step('b', 1, { title: 'Only to', to: 'payments' }), step('c', 2, { title: 'Nothing' })]);
    const lines = toMermaid(s).split('\n');
    expect(lines).toContain('  Note over shop: 1. Only from');
    expect(lines).toContain('  Note over payments: 2. Only to');
    expect(lines).toContain('  Note over customer: 3. Nothing');
  });

  it('adds an undeclared lane as a fallback participant once', () => {
    const s = story([step('a', 0, { title: 'A', from: 'shop', to: 'backoffice' }), step('b', 1, { title: 'B', from: 'backoffice', to: 'shop' })]);
    const lines = toMermaid(s).split('\n');
    expect(lines.filter((l) => l === '  participant backoffice')).toHaveLength(1);
    expect(lines.indexOf('  participant backoffice')).toBeLessThan(lines.indexOf('  shop->>backoffice: 1. A'));
  });

  it('emits alternate paths only when asked, as balanced opt blocks', () => {
    expect(toMermaid(example)).not.toContain('opt');
    const lines = toMermaid(example, { extensions: true }).split('\n');
    const opens = lines.filter((l) => l.trim().startsWith('opt '));
    const ends = lines.filter((l) => l.trim() === 'end');
    expect(opens).toEqual(['  opt 3a The payment provider declines the payment']);
    expect(ends).toHaveLength(opens.length);
    expect(lines).toContain('    Note over shop,payments: Then The shop records the rejection. → end of journey');
    expect(lines.indexOf('  opt 3a The payment provider declines the payment')).toBe(lines.indexOf('  shop->>payments: 3. Request payment') + 1);
  });

  it('describes stay and jump continuations', () => {
    const s = story([
      step('a', 0, { title: 'A', from: 'shop', extensions: [ext('retry', { when: 'busy', then: 'wait', continueAt: { kind: 'stay' } }), ext('skip', { when: 'done', then: 'skip', continueAt: { kind: 'step', step: 'b' } })] }),
      step('b', 1, { title: 'B', from: 'shop' }),
    ]);
    const text = toMermaid(s, { extensions: true });
    expect(text).toContain('Then wait → retry step 1');
    expect(text).toContain('Then skip → continue at step 2');
  });

  it('adds the data of each step as a note when asked', () => {
    const s = story([
      step('a', 0, { title: 'A', from: 'customer', to: 'app', out: [{ name: 'Cart' }] }),
      step('b', 1, { title: 'B', from: 'app', to: 'shop', in: [{ name: 'Cart', origin: { kind: 'step', ref: 'a' } }], out: [{ name: 'Order' }, { name: 'Receipt', final: true }] }),
      step('c', 2, { title: 'C', from: 'shop', to: 'payments' }),
    ]);
    expect(toMermaid(s)).not.toContain('Note');
    const lines = toMermaid(s, { data: true }).split('\n');
    expect(lines).toContain('  Note right of app: out Cart');
    expect(lines).toContain('  Note right of shop: in Cart · out Order, Receipt');
    expect(lines.filter((l) => l.includes('Note'))).toHaveLength(2);
    expect(lines.indexOf('  Note right of shop: in Cart · out Order, Receipt')).toBe(lines.indexOf('  app->>shop: 2. B') + 1);
  });

  it('sanitises text that could break or reinterpret the diagram', () => {
    expect(sanitizeMermaid('Validate & submit;\n  order #1 <b>{x}</b>: now')).toBe('Validate & submit order 1 bx/b now');
    const s = story([step('a', 0, { title: 'Evil; end\nNote over shop: pwned', from: 'shop', to: 'payments' })]);
    const lines = toMermaid(s).split('\n');
    expect(lines.filter((l) => l.includes('>>'))).toEqual(['  shop->>payments: 1. Evil end Note over shop pwned']);
    expect(lines).toHaveLength(6);
  });
});
