import { useEffect, type RefObject } from 'react';
import { gsap } from '@/lib/gsap';
import type { Architecture, LiveKind } from '@/config/content';
import { edgeKey } from '../graph';
import { createMarket, stepMarket } from './market';
import { createAi } from './ai';
import { createRoom } from './room';
import { makeWidget, type Widget } from './widgets';

/* ============================================================================
   LIVE — the system running inside the diagram.

   Packet beads already loop along every edge (usePackets). Each time one
   arrives, the target node takes it in: its readout reacts (the book
   applies an update, the quote re-prices, a fill moves the position) and
   its box pulses once. The source's readout hears it too (the feed handler
   flushes its buffer into the book). So the readouts never animate on a
   clock of their own; they move because something visibly reached them.
   The venue feed is the exception: it is the outside world, and ticks.

   Built once per diagram (rebuilt if the layout changes), driven from the
   GSAP ticker, nothing in React state.
   ========================================================================= */

/** How bright a node's box flashes when a packet lands, and how fast it
    fades. Packets land often (a busy node gets one every second or so), so
    the flash must be faint and short or every box reads as outlined. */
const PULSE = 0.4;
const PULSE_FADE = 6;

export function useLive(
  svgRef: RefObject<SVGSVGElement | null>,
  arch: Architecture | null,
  arriveRef: RefObject<((key: string) => void) | null>,
  rebuildKey: unknown,
) {
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !arch) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const m = createMarket();
    const ai = createAi();
    const room = createRoom();
    const widgets = new Map<string, Widget>();
    svg.querySelectorAll<SVGGElement>('[data-live]').forEach((host) => {
      const d = host.dataset;
      host.replaceChildren();
      widgets.set(
        d.node!,
        makeWidget(d.live as LiveKind, {
          host,
          m,
          ai,
          room,
          box: { x: Number(d.x), y: Number(d.y), w: Number(d.w), h: Number(d.h) },
        }),
      );
    });

    const pulses = new Map<string, { rect: SVGRectElement; v: number }>();
    svg.querySelectorAll<SVGRectElement>('[data-pulse]').forEach((rect) => {
      pulses.set(rect.dataset.pulse!, { rect, v: 0 });
    });

    const edges = new Map(arch.edges.map((e) => [edgeKey(e), e]));
    arriveRef.current = (key) => {
      const edge = edges.get(key);
      if (!edge) return;
      widgets.get(edge.to)?.onIn?.(edge.from);
      widgets.get(edge.from)?.onOut?.(edge.to);
      const pulse = pulses.get(edge.to);
      if (pulse) pulse.v = 1;
    };

    const tick = (_t: number, deltaMs: number) => {
      const dt = Math.min(deltaMs / 1000, 1 / 30) * (reduced ? 0.5 : 1);
      const venueTicks = stepMarket(m, dt);
      widgets.forEach((w) => w.frame(dt, venueTicks));
      pulses.forEach((p) => {
        if (p.v <= 0.002) {
          if (p.v !== 0) {
            p.v = 0;
            p.rect.setAttribute('opacity', '0');
          }
          return;
        }
        p.v *= Math.exp(-dt * PULSE_FADE);
        p.rect.setAttribute('opacity', (p.v * PULSE).toFixed(3));
      });
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      arriveRef.current = null;
      svg.querySelectorAll<SVGGElement>('[data-live]').forEach((host) => host.replaceChildren());
    };
  }, [svgRef, arch, arriveRef, rebuildKey]);
}
