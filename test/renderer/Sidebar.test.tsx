// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Sidebar } from '../../src/renderer/components/layout/Sidebar';
import { NAV_ITEMS, useNavigationStore } from '../../src/renderer/stores/navigation';

afterEach(() => {
  cleanup();
  useNavigationStore.setState(useNavigationStore.getInitialState(), true);
});

/** DC-0019 AC-8 */
it.each([['expanded', false], ['collapsed', true]])('marks only the active entry (%s)', (_name, sidebarCollapsed) => {
  useNavigationStore.setState({ sidebarCollapsed, activeView: 'dashboard' });
  render(<Sidebar />);
  for (const item of NAV_ITEMS) {
    act(() => useNavigationStore.setState({ activeView: item.id }));
    const active = screen.getByTitle(item.label);
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(active.getAttribute('aria-current')).toBe('page');
    expect(screen.getAllByTestId('active-marker')).toHaveLength(1);
    expect(active.contains(screen.getByTestId('active-marker'))).toBe(true);
  }
});
