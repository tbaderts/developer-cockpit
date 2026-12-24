// The page gets the events from preload, without Electron's own event object (DC-0016).
import { EventEmitter } from 'events';
import { expect, it, vi } from 'vitest';
import type { CockpitAPI } from '../../src/shared/types/ipc';

const electron = vi.hoisted(() => ({ exposed: {} as Record<string, unknown>, ipcRenderer: undefined as unknown }));
vi.mock('electron', async () => {
  const { EventEmitter: Emitter } = await import('events');
  electron.ipcRenderer = new Emitter();
  return {
    contextBridge: { exposeInMainWorld: (name: string, api: unknown) => { electron.exposed[name] = api; } },
    ipcRenderer: electron.ipcRenderer,
  };
});

it('passes on only the event, and stops after unsubscribing', async () => {
  await import('../../src/main/preload');
  const { events } = electron.exposed.cockpit as CockpitAPI;
  const ipcRenderer = electron.ipcRenderer as EventEmitter;
  const first = vi.fn();
  const second = vi.fn();
  const stop = events.subscribe(first);
  events.subscribe(second);

  const event = { type: 'file:changed', timestamp: 1, payload: { path: 'a' } };
  ipcRenderer.emit('cockpit:event', { sender: 'ipcRenderer', ports: [] }, event);
  expect(first.mock.calls).toEqual([[event]]);

  stop();
  stop();
  ipcRenderer.emit('cockpit:event', { sender: 'ipcRenderer' }, event);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);
  expect(ipcRenderer.listenerCount('cockpit:event')).toBe(1);
});
