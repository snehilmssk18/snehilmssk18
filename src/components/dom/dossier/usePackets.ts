import { useEffect, type RefObject } from 'react';
import { gsap } from '@/lib/gsap';

/* ============================================================================
   PACKETS — beads travelling the edges.

   Each edge carries one bead per ~220 view units of its length, spaced
   evenly, so a long return route is not emptier than a short hop. Paths are
   sampled once into lookup tables (getPointAtLength is far too slow to call
   per bead per frame); every frame is then interpolation and one transform
   write per bead. Positions are integrated (`t += rate * dt`), so a change
   of speed never makes a bead jump.

   Speed follows the trace: edges on the hovered node's path run faster,
   everything else slows, each easing towards its target rate. Under reduced
   motion everything runs at half speed: ambient, not travel.

   Per-frame values stay out of React (CLAUDE.md): the trace arrives through
   a ref the dossier writes when focus changes.
   ========================================================================= */

/** View units per second along the path. */
const SPEED = 92;
const SPACING = 220;
const SAMPLE_STEP = 4;
/** Fraction of the path over which a bead swells in and shrinks out. */
const EDGE_FADE = 0.07;

export type PacketTrace = { tracing: boolean; edges: Record<string, 'near' | 'far' | undefined> };

const RATE = { near: 2.3, far: 1.4, off: 0.55, idle: 1 } as const;

type Lane = {
  key: string;
  feedback: boolean;
  length: number;
  lut: Float32Array;
  beads: { el: SVGGElement; t: number }[];
  rate: number;
};

/** `arriveRef` hears every bead that reaches the end of its edge: that is
    what makes the live readouts move (useLive). */
export function usePackets(
  svgRef: RefObject<SVGSVGElement | null>,
  traceRef: RefObject<PacketTrace>,
  arriveRef: RefObject<((key: string) => void) | null>,
  rebuildKey: unknown,
) {
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const NS = 'http://www.w3.org/2000/svg';

    const lanes: Lane[] = [];
    svg.querySelectorAll<SVGPathElement>('[data-edge-path]').forEach((path) => {
      const key = path.dataset.edgePath!;
      const host = svg.querySelector<SVGGElement>(`[data-beads="${key}"]`);
      if (!host) return;
      const length = path.getTotalLength();
      const n = Math.max(2, Math.ceil(length / SAMPLE_STEP) + 1);
      const lut = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const p = path.getPointAtLength((i / (n - 1)) * length);
        lut[i * 2] = p.x;
        lut[i * 2 + 1] = p.y;
      }

      host.replaceChildren();
      const count = Math.max(1, Math.round(length / SPACING));
      const beads = Array.from({ length: count }, (_, i) => {
        // A solid slate bead lit from above, like the field's.
        const g = document.createElementNS(NS, 'g');
        const body = document.createElementNS(NS, 'circle');
        body.setAttribute('r', '3.4');
        body.setAttribute('class', 'body');
        const glint = document.createElementNS(NS, 'circle');
        glint.setAttribute('r', '1.15');
        glint.setAttribute('cx', '-0.9');
        glint.setAttribute('cy', '-1.2');
        glint.setAttribute('class', 'glint');
        g.append(body, glint);
        host.append(g);
        return { el: g, t: (i + 0.5) / count + (Math.random() - 0.5) * (0.4 / count) };
      });

      lanes.push({ key, feedback: path.dataset.feedback !== undefined, length, lut, beads, rate: 1 });
    });

    const place = (lane: Lane) => {
      const { lut } = lane;
      const n = lut.length / 2;
      lane.beads.forEach((bead) => {
        const f = bead.t * (n - 1);
        const i = Math.min(n - 2, Math.floor(f));
        const k = f - i;
        const x = lut[i * 2] + (lut[i * 2 + 2] - lut[i * 2]) * k;
        const y = lut[i * 2 + 1] + (lut[i * 2 + 3] - lut[i * 2 + 1]) * k;
        const s = Math.max(0, Math.min(1, bead.t / EDGE_FADE, (1 - bead.t) / EDGE_FADE));
        bead.el.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(3)})`);
      });
    };

    const tick = (_time: number, deltaMs: number) => {
      const dt = Math.min(deltaMs / 1000, 1 / 30) * (reduced ? 0.5 : 1);
      const trace = traceRef.current;
      lanes.forEach((lane) => {
        const tier = trace.tracing ? (trace.edges[lane.key] ?? 'off') : 'idle';
        const target = RATE[tier] * (lane.feedback ? 0.7 : 1);
        // Eased, not snapped: beads gather speed over most of a second.
        lane.rate += (target - lane.rate) * (1 - Math.exp(-dt * 2.4));
        const step = (SPEED * lane.rate * dt) / lane.length;
        lane.beads.forEach((bead) => {
          bead.t += step;
          if (bead.t >= 1) {
            bead.t %= 1;
            arriveRef.current?.(lane.key);
          }
        });
        place(lane);
      });
    };

    lanes.forEach(place);
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      lanes.forEach((lane) => lane.beads.forEach((b) => b.el.remove()));
    };
  }, [svgRef, traceRef, arriveRef, rebuildKey]);
}
