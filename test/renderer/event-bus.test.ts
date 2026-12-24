import { beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from '../../src/renderer/lib/event-bus';
import type { CockpitEvent } from '../../src/shared/types/events';
import { fakeEvents } from './event-fixtures';

describe('EventBus (DC-0016)', () => {
  let bus: EventBus;
  let events: ReturnType<typeof fakeEvents>;
  let statuses: boolean[];
  let received: CockpitEvent[];

  beforeEach(() => {
    bus = new EventBus();
    events = fakeEvents();
    statuses = [];
    received = [];
    bus.on('connection:status', (e) => statuses.push((e.payload as { connected: boolean }).connected));
    bus.on('file:changed', (e) => received.push(e));
  });

  it('delivers an event once, to its type and to "*"', () => {
    const all: string[] = [];
    bus.connect(events.subscribe);
    bus.on('*', (e) => all.push(e.type));
    events.send('file:changed', { path: 'a' });
    events.send('ai:done');
    expect(received.map((e) => e.payload)).toEqual([{ path: 'a' }]);
    expect(all).toEqual(['file:changed', 'ai:done']);
  });

  it('is connected from subscribing until disconnecting', () => {
    expect(bus.connected).toBe(false);
    bus.connect(events.subscribe);
    expect(bus.connected).toBe(true);
    expect(statuses).toEqual([true]);
    bus.disconnect();
    expect(bus.connected).toBe(false);
    expect(statuses).toEqual([true, false]);
    events.send('file:changed');
    expect(received).toEqual([]);
    expect(events.listeners.size).toBe(0);
    bus.disconnect();
    expect(statuses).toEqual([true, false]);
  });

  it('connecting again does not double events', () => {
    bus.connect(events.subscribe);
    bus.connect(events.subscribe);
    events.send('file:changed');
    expect(received).toHaveLength(1);
    // React's development mode mounts, unmounts and mounts again.
    bus.disconnect();
    bus.connect(events.subscribe);
    events.send('file:changed');
    expect(received).toHaveLength(2);
    expect(bus.connected).toBe(true);
  });

  it('keeps the order', () => {
    bus.connect(events.subscribe);
    for (let i = 0; i < 50; i++) events.send('file:changed', i);
    expect(received.map((e) => e.payload)).toEqual(Array.from({ length: 50 }, (_, i) => i));
  });
});
