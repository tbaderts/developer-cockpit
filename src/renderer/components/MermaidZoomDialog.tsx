import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

interface MermaidZoomDialogProps {
  /** Rendered (sanitised) Mermaid SVG markup. */
  svg: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 10;
const STEP = 1.25;
/** Pointer movement (px) that makes a press a pan; below it, it stays a click that a linked node receives. */
const PAN_THRESHOLD = 4;
const FIT: View = { scale: 1, x: 0, y: 0 };

const clamp = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

/** Zooms to `scale` keeping the viewport point (px, py) fixed under the cursor. */
function zoomAt(view: View, scale: number, px: number, py: number): View {
  const next = clamp(scale);
  const ratio = next / view.scale;
  return { scale: next, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio };
}

/** A full-screen view of a Mermaid diagram: fits the window, zooms with the wheel or buttons, pans by dragging. */
export function MermaidZoomDialog({ svg, open, onOpenChange }: MermaidZoomDialogProps) {
  const [view, setView] = useState<View>(FIT);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; panning: boolean } | null>(null);

  useEffect(() => { if (open) setView(FIT); }, [open]);

  // React registers wheel listeners as passive, so preventDefault (to stop page zoom/scroll) needs a native one.
  useEffect(() => {
    if (!viewport) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setView((v) => zoomAt(v, v.scale * factor, e.clientX - rect.left, e.clientY - rect.top));
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [viewport]);

  const zoomCentre = useCallback((factor: number) => {
    const rect = viewport?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 0;
    const cy = rect ? rect.height / 2 : 0;
    setView((v) => zoomAt(v, v.scale * factor, cx, cy));
  }, [viewport]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomCentre(STEP); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomCentre(1 / STEP); }
    else if (e.key === '0') { e.preventDefault(); setView(FIT); }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, panning: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.panning) {
      if (Math.hypot(dx, dy) < PAN_THRESHOLD) return;
      // Capturing sends the click to the viewport, so it must not happen before the press is a pan.
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    drag.current = { ...d, x: e.clientX, y: e.clientY, panning: true };
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null;
  };

  const onPointerLeave = () => {
    // Without capture the release outside is never seen.
    if (!drag.current?.panning) drag.current = null;
  };

  const toolButton = 'rounded-md p-1.5 text-muted-foreground hover:bg-accent/60 hover:text-foreground disabled:opacity-40';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[95vh] w-[95vw] max-w-none flex-col gap-0 p-0"
        aria-describedby={undefined}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-12">
          <DialogTitle className="mr-auto text-sm font-medium">Diagram</DialogTitle>
          <button
            type="button" className={toolButton} aria-label="Zoom out" title="Zoom out (-)"
            onClick={() => zoomCentre(1 / STEP)} disabled={view.scale <= MIN_SCALE}
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span data-testid="mermaid-zoom-level" className="w-12 text-center text-xs tabular-nums text-muted-foreground">
            {Math.round(view.scale * 100)}%
          </span>
          <button
            type="button" className={toolButton} aria-label="Zoom in" title="Zoom in (+)"
            onClick={() => zoomCentre(STEP)} disabled={view.scale >= MAX_SCALE}
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button type="button" className={toolButton} aria-label="Fit to window" title="Fit to window (0)" onClick={() => setView(FIT)}>
            <Maximize className="h-4 w-4" />
          </button>
        </div>
        <div
          ref={setViewport}
          data-testid="mermaid-zoom-viewport"
          className="relative min-h-0 flex-1 cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={onPointerLeave}
          onDragStart={(e) => e.preventDefault()}
          onDoubleClick={() => setView(FIT)}
        >
          <div
            className="absolute inset-0 origin-top-left p-6 [&_svg]:h-full [&_svg]:w-full [&_svg]:max-w-none!"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            // Same sanitised mermaid output as the inline diagram (securityLevel 'strict').
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
