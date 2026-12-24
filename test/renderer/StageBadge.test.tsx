// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { StageBadge } from '../../src/renderer/views/spec-tickets/StageProgress';
import type { SpecTicketSummary } from '../../src/shared/types/specTickets';
import { summary } from './ticket-fixtures';

const RED = 'bg-destructive';
const REQUEST = { stage: 'design', feedback: 'Use one table', by: 'Alice' };

function badge(overrides: Partial<SpecTicketSummary>) {
  const el = render(<StageBadge ticket={summary('SPEC-0001', overrides)} />).container.firstElementChild as HTMLElement;
  return { text: el.textContent, red: el.classList.contains(RED), title: el.title };
}

// DC-0011 AC-5, AC-6
describe('StageBadge', () => {
  afterEach(cleanup);

  it('names the stage that awaits approval, not in red', () => {
    expect(badge({ status: 'design', awaiting: 'design' })).toMatchObject({ text: 'design · awaiting approval', red: false });
  });

  it('keeps blocked red', () => {
    expect(badge({ status: 'blocked', blockedFrom: 'design' })).toMatchObject({ text: 'blocked', red: true });
  });

  it('shows requested changes with the feedback as tooltip', () => {
    expect(badge({ status: 'design', changesRequested: REQUEST })).toEqual({ text: 'design · changes requested', red: false, title: 'Use one table' });
  });

  it('shows the plain stage otherwise; archived and blocked win', () => {
    expect(badge({ status: 'design' }).text).toBe('design');
    expect(badge({ status: 'design', changesRequested: null }).text).toBe('design');
    expect(badge({ status: 'done', archived: true, changesRequested: REQUEST }).text).toBe('archived');
    expect(badge({ status: 'blocked', changesRequested: REQUEST }).text).toBe('blocked');
  });
});
