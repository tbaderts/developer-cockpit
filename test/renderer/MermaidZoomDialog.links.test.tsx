// @vitest-environment jsdom
// A click on a linked node reaches the link in the enlarged diagram; a drag pans (DC-0014 AC-1).
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MermaidZoomDialog } from '@/components/MermaidZoomDialog';

// jsdom has no PointerEvent, so fireEvent.pointer* would drop clientX/pointerId.
beforeAll(() => {
  class FakePointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  vi.stubGlobal('PointerEvent', FakePointerEvent);
});
afterEach(cleanup);

function setup() {
  render(<MermaidZoomDialog open onOpenChange={() => undefined} svg={'<svg><a id="node" href="https://example.test/"><text>Node</text></a></svg>'} />);
  const viewport = screen.getByTestId('mermaid-zoom-viewport');
  const capture = vi.fn();
  viewport.setPointerCapture = capture;
  const link = document.getElementById('node')!;
  const transform = () => (viewport.firstElementChild as HTMLElement).style.transform;
  return { viewport, capture, link, transform };
}

describe('MermaidZoomDialog links', () => {
  it('a click reaches the link, a drag pans', () => {
    const { viewport, capture, link, transform } = setup();
    fireEvent.pointerDown(link, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(link, { pointerId: 1, clientX: 12, clientY: 11 });
    fireEvent.pointerUp(link, { pointerId: 1 });
    // Without capture the browser sends the click to the link and not to the viewport.
    expect(capture).not.toHaveBeenCalled();
    expect(transform()).toContain('translate(0px, 0px)');

    fireEvent.pointerDown(link, { button: 0, pointerId: 2, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(link, { pointerId: 2, clientX: 40, clientY: 30 });
    fireEvent.pointerMove(viewport, { pointerId: 2, clientX: 41, clientY: 30 });
    expect(capture.mock.calls).toEqual([[2]]);
    expect(transform()).toContain('translate(31px, 20px)');
  });

  it('the browser does not drag the link itself', () => {
    const { link } = setup();
    const event = createEvent.dragStart(link);
    fireEvent(link, event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('a press that leaves the diagram before panning does not pan later', () => {
    const { viewport, transform } = setup();
    fireEvent.pointerDown(viewport, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerOut(viewport, { pointerId: 1, relatedTarget: document.body });
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 80, clientY: 80 });
    expect(transform()).toContain('translate(0px, 0px)');
  });
});
