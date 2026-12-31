// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

/** The sidebar's header: the part above the navigation. */
const header = () => within(screen.getByRole('navigation').previousElementSibling as HTMLElement);

/** DC-0022 AC-1 */
it('the expanded sidebar is headed by the logo', () => {
  render(<Sidebar />);
  expect(header().getAllByRole('img')).toEqual([header().getByRole('img', { name: 'Developer Cockpit' })]);
  expect(screen.queryByText('Dev Cockpit')).toBeNull();
  fireEvent.click(header().getByRole('button', { name: 'Collapse sidebar' }));
  expect(useNavigationStore.getState().sidebarCollapsed).toBe(true);
});

/** DC-0022 AC-2 */
it('the collapsed sidebar shows the mark as its expand button', () => {
  render(<Sidebar />);
  const toggle = header().getByRole('button');
  toggle.focus();
  fireEvent.click(toggle);

  expect(header().queryByRole('img')).toBeNull();
  // The same native button: it keeps the focus, and takes Enter and Space.
  expect(header().getAllByRole('button')).toEqual([toggle]);
  expect(document.activeElement).toBe(toggle);
  expect(toggle.tagName).toBe('BUTTON');
  expect(toggle).toBe(header().getByRole('button', { name: 'Expand sidebar' }));
  const [mark, arrow] = [...toggle.querySelectorAll('svg')];
  expect(mark.querySelector('path[d="M23 27L32 36L23 45"]')).not.toBeNull();
  // The arrow takes the mark's place while the button is hovered or focused, and only then.
  const classes = (e: Element) => e.getAttribute('class')!.split(' ').filter((c) => /hidden|block/.test(c)).sort();
  expect(toggle.classList.contains('group')).toBe(true);
  expect(classes(mark)).toEqual(['group-focus-visible:hidden', 'group-hover:hidden']);
  expect(classes(arrow)).toEqual(['group-focus-visible:block', 'group-hover:block', 'hidden']);

  fireEvent.click(toggle);
  expect(useNavigationStore.getState().sidebarCollapsed).toBe(false);
  expect(header().getByRole('button', { name: 'Collapse sidebar' })).toBe(toggle);
});
