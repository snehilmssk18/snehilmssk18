import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { gsap } from '@/lib/gsap';
import type { Geometry } from './layout';
import { applyCamera, IDENTITY, type Camera } from './walkthrough';

/* ============================================================================
   PINCH ZOOM — phones only.

   The whole diagram fits the screen; this lets the visitor look closer. Two
   fingers zoom about their midpoint and pan with it; one finger pans once
   zoomed in; a double tap zooms in on the spot (or back out). It drives the
   same camera group the desktop walkthrough uses ([data-camera]), which is
   free on phones because the walkthrough is off there.

   At rest the diagram takes no gestures but pinches: a vertical swipe still
   scrolls the room down to the reading band (touch-action: pan-y). Zoomed
   in, every gesture belongs to the diagram (touch-action: none). A drag
   never counts as a tap, so panning across a box does not open it.
   ========================================================================= */

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.6;
const DOUBLE_TAP_MS = 300;
const TAP_SLOP = 8;

type Pt = { x: number; y: number };

export function usePinchZoom(
  cellRef: RefObject<HTMLDivElement | null>,
  svgRef: RefObject<SVGSVGElement | null>,
  camRef: RefObject<Camera>,
  geometry: Geometry | null,
  enabled: boolean,
) {
  const [zoomed, setZoomed] = useState(false);
  const zoomedRef = useRef(false);
  const glide = useRef<gsap.core.Tween | null>(null);

  /** Screen point → view coordinates, and the visible span in view units. */
  const frame = useCallback(() => {
    const cell = cellRef.current;
    if (!cell || !geometry) return null;
    const r = cell.getBoundingClientRect();
    const m = Math.min(r.width / geometry.width, r.height / geometry.height);
    const offX = (r.width - geometry.width * m) / 2;
    const offY = (r.height - geometry.height * m) / 2;
    return {
      r,
      m,
      toView: (p: Pt) => ({ x: (p.x - r.left - offX) / m, y: (p.y - r.top - offY) / m }),
      vis: { x0: -offX / m, x1: (r.width - offX) / m, y0: -offY / m, y1: (r.height - offY) / m },
    };
  }, [cellRef, geometry]);

  /** Keeps the diagram covering the view once zoomed, centred when not. */
  const clamp = useCallback(
    (c: Camera) => {
      const f = frame();
      if (!f || !geometry) return c;
      const fit = (t: number, size: number, lo: number, hi: number) =>
        size >= hi - lo ? Math.min(lo, Math.max(hi - size, t)) : (lo + hi) / 2 - size / 2;
      return {
        s: c.s,
        x: fit(c.x, geometry.width * c.s, f.vis.x0, f.vis.x1),
        y: fit(c.y, geometry.height * c.s, f.vis.y0, f.vis.y1),
      };
    },
    [frame, geometry],
  );

  const write = useCallback(
    (c: Camera) => {
      const cell = cellRef.current;
      const camera = svgRef.current?.querySelector<SVGGElement>('[data-camera]');
      if (!camera || !cell) return;
      Object.assign(camRef.current, c);
      applyCamera(camera, camRef.current);
      const isZoomed = c.s > 1.01;
      cell.style.touchAction = isZoomed ? 'none' : 'pan-y';
      if (isZoomed !== zoomedRef.current) {
        zoomedRef.current = isZoomed;
        setZoomed(isZoomed);
      }
    },
    [cellRef, svgRef, camRef],
  );

  const animateTo = useCallback(
    (to: Camera) => {
      const from = { ...camRef.current };
      glide.current?.kill();
      glide.current = gsap.to(from, { ...to, duration: 0.55, ease: 'power3.out', onUpdate: () => write({ ...from }) });
    },
    [camRef, write],
  );

  const reset = useCallback(() => animateTo({ ...IDENTITY }), [animateTo]);

  useEffect(() => {
    const cell = cellRef.current;
    if (!enabled || !cell || !geometry) return;
    write({ ...IDENTITY });

    const pointers = new Map<number, Pt>();
    let start: { dist: number; mid: Pt; cam: Camera } | null = null;
    let down: Pt | null = null;
    let moved = 0;
    let suppressClick = false;
    let lastTap = { t: 0, x: 0, y: 0 };

    const zoomAbout = (base: Camera, s: number, anchorView: Pt, shift: Pt) => {
      const k = s / base.s;
      return clamp({
        s,
        x: anchorView.x - (anchorView.x - base.x) * k + shift.x,
        y: anchorView.y - (anchorView.y - base.y) * k + shift.y,
      });
    };

    const two = () => {
      const [a, b] = [...pointers.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };

    const onDown = (e: PointerEvent) => {
      glide.current?.kill();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        down = { x: e.clientX, y: e.clientY };
        moved = 0;
        start = { dist: 0, mid: down, cam: { ...camRef.current } };
      } else if (pointers.size === 2) {
        const t = two();
        start = { dist: t.dist, mid: t.mid, cam: { ...camRef.current } };
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) || !start) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const f = frame();
      if (!f) return;
      if (down) moved = Math.max(moved, Math.hypot(e.clientX - down.x, e.clientY - down.y));

      if (pointers.size >= 2 && start.dist > 0) {
        const t = two();
        const s = Math.min(MAX_ZOOM, Math.max(1, start.cam.s * (t.dist / start.dist)));
        const anchor = f.toView(start.mid);
        write(zoomAbout(start.cam, s, anchor, { x: (t.mid.x - start.mid.x) / f.m, y: (t.mid.y - start.mid.y) / f.m }));
      } else if (pointers.size === 1 && camRef.current.s > 1.01 && down) {
        write(
          clamp({
            s: start.cam.s,
            x: start.cam.x + (e.clientX - down.x) / f.m,
            y: start.cam.y + (e.clientY - down.y) / f.m,
          }),
        );
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (moved > TAP_SLOP) suppressClick = true;
      if (pointers.size === 1) {
        // A pinch ended with a finger still down: carry on panning from here.
        const [p] = [...pointers.values()];
        down = p;
        start = { dist: 0, mid: p, cam: { ...camRef.current } };
        return;
      }
      if (pointers.size > 0) return;

      // A clean tap: two in quick succession zoom in on the spot, or out.
      if (moved <= TAP_SLOP && e.type === 'pointerup') {
        const now = performance.now();
        if (now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24) {
          lastTap.t = 0;
          const f = frame();
          if (f) {
            animateTo(
              camRef.current.s > 1.01
                ? { ...IDENTITY }
                : zoomAbout(camRef.current, DOUBLE_TAP_ZOOM, f.toView({ x: e.clientX, y: e.clientY }), { x: 0, y: 0 }),
            );
          }
        } else {
          lastTap = { t: now, x: e.clientX, y: e.clientY };
        }
      }
      start = null;
      down = null;
    };

    // A drag that ends on a box must not open it.
    const onClick = (e: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.stopPropagation();
      e.preventDefault();
    };

    cell.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    cell.addEventListener('click', onClick, true);

    return () => {
      cell.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      cell.removeEventListener('click', onClick, true);
      cell.style.touchAction = '';
      zoomedRef.current = false;
      setZoomed(false);
      Object.assign(camRef.current, IDENTITY);
      const camera = svgRef.current?.querySelector<SVGGElement>('[data-camera]');
      if (camera) applyCamera(camera, camRef.current);
    };
  }, [enabled, geometry, cellRef, svgRef, camRef, frame, clamp, write, animateTo]);

  return { zoomed, reset };
}
