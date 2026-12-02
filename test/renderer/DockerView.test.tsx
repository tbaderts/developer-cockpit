// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { DockerView } from '../../src/renderer/views/docker/DockerView';
import { useDockerStore } from '../../src/renderer/stores/docker';
import type { CockpitConfig } from '../../src/shared/types/config';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';

function setConfig(overrides: Partial<CockpitConfig['infrastructure']> = {}) {
  const config = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, ...overrides } };
  (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
    config: { load: vi.fn(async () => config) },
    docker: {
      list: vi.fn(async () => ({ ok: true, containers: [] })),
      logs: vi.fn(async () => ({ ok: true, logs: '' })),
    },
  };
}

const CONTAINERS = [
  { id: 'abc', name: 'oms-core', image: 'oms-core:latest', status: 'running', health: 'healthy', state: 'Up 5 minutes', cpu: '0.42%', memory: '128MiB / 8GiB', ports: '0.0.0.0:8090->8090/tcp' },
  { id: 'def', name: 'exchange-simulator', image: 'oms-exchange-simulator:latest', status: 'restarting', health: '', state: 'Restarting (1) 10s ago', cpu: '0%', memory: '64MiB / 8GiB', ports: '' },
  { id: 'ghi', name: 'old-container', image: 'test:1.0', status: 'exited', health: '', state: 'Exited (1) 2h ago', cpu: '', memory: '', ports: '' },
];

describe('DockerView', () => {
  afterEach(() => {
    cleanup();
    useDockerStore.setState(useDockerStore.getInitialState(), true);
  });

  it('AC-4: shows disabled notice when dockerEnabled is false', async () => {
    setConfig({ dockerEnabled: false });
    render(<DockerView />);
    await waitFor(() => {
      expect(screen.getByText(/Docker monitoring is disabled/i)).toBeTruthy();
    });
    // The docker.list IPC should NOT have been called.
    const listFn = (window.cockpit as { docker: { list: ReturnType<typeof vi.fn> } }).docker.list;
    expect(listFn).not.toHaveBeenCalled();
  });

  it('AC-6: updates container status on refresh without full reload', async () => {
    let callCount = 0;
    const config = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, dockerEnabled: true, dockerRefreshIntervalSeconds: 1 } };
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
      config: { load: vi.fn(async () => config) },
      docker: {
        list: vi.fn(async () => {
          callCount++;
          if (callCount === 1) return { ok: true, containers: CONTAINERS };
          const updated = CONTAINERS.map((c) =>
            c.name === 'oms-core' ? { ...c, status: 'exited', state: 'Exited (1) 30s ago' } : c
          );
          return { ok: true, containers: updated };
        }),
        logs: vi.fn(async () => ({ ok: true, logs: '' })),
      },
    };

    render(<DockerView />);

    // Wait for the first render
    await waitFor(() => {
      expect(screen.getByText('oms-core')).toBeTruthy();
    });
    // Initially running
    expect(screen.getByTestId('docker-status-running')).toBeTruthy();

    // Wait for the second refresh (1s interval): oms-core's running dot should be gone.
    // (There are 3 containers; only oms-core was running, so the running dot disappears.)
    await waitFor(() => {
      expect(screen.queryByTestId('docker-status-running')).toBeNull();
    }, { timeout: 3000 });

    // oms-core's row now shows an exited status (find it by the container's name button)
    const omsCoreBtn = screen.getByTestId('docker-container-oms-core');
    const row = omsCoreBtn.closest('tr');
    expect(row?.querySelector('[data-testid="docker-status-exited"]')).toBeTruthy();
  });

  it('AC-8: retains last known list on transient failure', async () => {
    let callCount = 0;
    const config = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, dockerEnabled: true, dockerRefreshIntervalSeconds: 1 } };
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
      config: { load: vi.fn(async () => config) },
      docker: {
        list: vi.fn(async () => {
          callCount++;
          if (callCount === 1) return { ok: true, containers: CONTAINERS };
          return { ok: false, code: 'unavailable', message: 'Docker daemon not reachable' };
        }),
        logs: vi.fn(async () => ({ ok: true, logs: '' })),
      },
    };

    render(<DockerView />);

    // First render shows the containers
    await waitFor(() => {
      expect(screen.getByText('oms-core')).toBeTruthy();
    });

    // Wait for the second refresh to fail
    await waitFor(() => {
      expect(screen.getByText(/Connection lost/i)).toBeTruthy();
    }, { timeout: 3000 });

    // The last known containers are still shown
    expect(screen.getByText('oms-core')).toBeTruthy();
    expect(screen.getByText('exchange-simulator')).toBeTruthy();
  });
});

describe('DockerView image freshness (SPEC-0084)', () => {
  afterEach(() => {
    cleanup();
    useDockerStore.setState(useDockerStore.getInitialState(), true);
  });

  function showContainers(containers: unknown[]) {
    const config = { ...DEFAULT_CONFIG, infrastructure: { ...DEFAULT_CONFIG.infrastructure, dockerEnabled: true, dockerRefreshIntervalSeconds: 60 } };
    (window as unknown as { cockpit: Record<string, unknown> }).cockpit = {
      config: { load: vi.fn(async () => config) },
      docker: { list: vi.fn(async () => ({ ok: true, containers })), logs: vi.fn(async () => ({ ok: true, logs: '' })) },
    };
    render(<DockerView />);
  }

  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600_000 - 60_000).toISOString();
  const [core, sim, old] = CONTAINERS;

  it('SPEC-0084 AC-1: shows the image build age with the exact time on hover', async () => {
    showContainers([{ ...core, imageCreated: twoDaysAgo }]);
    const age = await screen.findByText('built 2 d ago');
    const cell = age.closest('td')!;
    expect(cell.textContent).toContain('oms-core:latest');
    expect(cell.getAttribute('title')).toBe(`Built ${twoDaysAgo.slice(0, 16).replace('T', ' ')} UTC`);
  });

  it('SPEC-0084 AC-2/AC-3: shows newer image and source changed badges', async () => {
    showContainers([
      { ...core, imageCreated: twoDaysAgo, newerImage: true },
      { ...sim, imageCreated: twoDaysAgo, newerImage: false, sourceChange: { kind: 'commit', at: '2026-11-30T16:04:55.000Z', commit: '1f9a28d', subject: 'feat: bust and correct' } },
      { ...old, imageCreated: twoDaysAgo, sourceChange: { kind: 'uncommitted', at: '2026-11-30T09:00:00.000Z' } },
    ]);
    const newer = await screen.findByTestId('docker-newer-image-oms-core');
    expect(newer.textContent).toBe('newer image');
    expect(newer.getAttribute('title')).toMatch(/recreate the container/);
    expect(screen.queryByTestId('docker-newer-image-exchange-simulator')).toBeNull();
    expect(screen.queryByTestId('docker-source-changed-oms-core')).toBeNull();

    const commit = screen.getByTestId('docker-source-changed-exchange-simulator');
    expect(commit.textContent).toBe('source changed');
    expect(commit.getAttribute('title')).toBe('Commit 1f9a28d feat: bust and correct at 2026-11-30 16:04 UTC, after the image was built; rebuild the image');
    expect(screen.getByTestId('docker-source-changed-old-container').getAttribute('title')).toBe(
      'Uncommitted changes at 2026-11-30 09:00 UTC, after the image was built; rebuild the image',
    );
  });

  it('SPEC-0084 AC-6: summarises outdated containers', async () => {
    showContainers([
      { ...core, newerImage: true, sourceChange: { kind: 'uncommitted', at: '2026-11-30T09:00:00.000Z' } }, // both badges: counted once
      { ...sim, sourceChange: { kind: 'commit', at: '2026-11-30T09:00:00.000Z', commit: 'abc', subject: 's' } },
      { ...old, imageCreated: twoDaysAgo, newerImage: false }, // old but current: not outdated
    ]);
    const summary = await screen.findByTestId('docker-outdated-summary');
    expect(summary.textContent).toBe('2 of 3 containers run an outdated image');
  });

  it('SPEC-0084 AC-6: shows no summary when nothing is outdated', async () => {
    showContainers([{ ...core, imageCreated: twoDaysAgo, newerImage: false }]);
    await screen.findByText('built 2 d ago');
    expect(screen.queryByTestId('docker-outdated-summary')).toBeNull();
  });
});
