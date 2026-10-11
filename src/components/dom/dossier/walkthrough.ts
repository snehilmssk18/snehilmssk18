import { gsap } from '@/lib/gsap';
import type { WalkStep } from '@/config/content';
import type { Geometry } from './layout';
import type { Trace } from './graph';

/* ============================================================================
   WALKTHROUGH — the diagram plays like an explainer.

   One GSAP timeline per run, built from the project's script, so play,
   pause, scrub and step are exact and free. For each step:

   - the camera (a transform on the diagram's camera group) frames the
     step's nodes; under reduced motion it cuts through a quick fade instead
     of gliding (no vestibular pan or zoom); down the page on phones it
     scrolls the room to the step instead of zooming;
   - a tagged bead (accent, ringed, carrying the payload label) travels each
     flow edge; fan-outs travel together;
   - the step holds long enough to read its caption.

   Everything that must survive scrubbing is a tween (camera, beads, their
   opacity); the step index is derived from the playhead, never from
   callbacks, so scrubbing backwards lands on the right caption.
   ========================================================================= */

export type Camera = { x: number; y: number; s: number };

export const IDENTITY: Camera = { x: 0, y: 0, s: 1 };

const MAX_ZOOM = 1.75;
const PAD = 70;
const MOVE = 1.1;
const FLOW_AT = 0.85;
const BEAD_SPEED = 230;

export function applyCamera(el: SVGGElement, c: Camera) {
  el.setAttribute('transform', `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)}) scale(${c.s.toFixed(4)})`);
}

const involved = (step: WalkStep) => {
  const ids = new Set(step.focus);
  step.flow?.forEach(([a, b]) => {
    ids.add(a);
    ids.add(b);
  });
  return ids;
};

/** The camera that frames a step's nodes in the view. */
export function frameFor(step: WalkStep, g: Geometry): Camera {
  const ids = involved(step);
  const nodes = g.nodes.filter((n) => ids.has(n.id));
  if (nodes.length === 0) return IDENTITY;
  const x0 = Math.min(...nodes.map((n) => n.x - n.w / 2)) - PAD;
  const x1 = Math.max(...nodes.map((n) => n.x + n.w / 2)) + PAD;
  const y0 = Math.min(...nodes.map((n) => n.y)) - PAD;
  const y1 = Math.max(...nodes.map((n) => n.y + n.h)) + PAD;
  const s = Math.max(1, Math.min(MAX_ZOOM, g.width / (x1 - x0), g.height / (y1 - y0)));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { x: g.width / 2 - cx * s, y: g.height / 2 - cy * s, s };
}

/** What a step lights: its nodes in hand, the flow and its ends near. */
export function stepTrace(step: WalkStep): Trace {
  const nodes: Trace['nodes'] = {};
  const edges: Trace['edges'] = {};
  step.flow?.forEach(([a, b]) => {
    edges[`${a}-${b}`] = 'near';
    nodes[a] = 'near';
    nodes[b] = 'near';
  });
  step.focus.forEach((id) => {
    nodes[id] = 'self';
  });
  return { nodes, edges };
}

type Handles = {
  svg: SVGSVGElement;
  camera: SVGGElement;
  cam: Camera;
  /** Pool of tagged beads, the first carries the payload label. */
  tags: SVGGElement[];
  label: SVGTextElement;
  room: HTMLElement;
  geometry: Geometry;
  reduced: boolean;
  onStep: (index: number) => void;
  onProgress: (p: number) => void;
  onDone: () => void;
};

export function buildWalk(steps: WalkStep[], h: Handles) {
  const { svg, camera, cam, tags, label, room, geometry: g, reduced } = h;
  const starts: number[] = [];
  let current = -1;

  const tl = gsap.timeline({
    paused: true,
    onUpdate() {
      const t = tl.time();
      let i = 0;
      while (i + 1 < starts.length && starts[i + 1] <= t + 1e-4) i++;
      if (i !== current) {
        current = i;
        h.onStep(i);
      }
      h.onProgress(tl.progress());
    },
    onComplete: () => h.onDone(),
  });

  const moveCamera = (to: Camera, at: number, duration: number) => {
    if (g.vertical) return;
    if (reduced) {
      tl.to(camera, { opacity: 0, duration: 0.18, ease: 'power1.in' }, at)
        .to(cam, { ...to, duration: 0.01, onUpdate: () => applyCamera(camera, cam) }, at + 0.18)
        .to(camera, { opacity: 1, duration: 0.3, ease: 'power1.out' }, at + 0.2);
      return;
    }
    tl.to(cam, { ...to, duration, ease: 'power3.inOut', onUpdate: () => applyCamera(camera, cam) }, at);
  };

  /* Phones: bring the step's first node into the upper third of the room. */
  const scrollTo = (step: WalkStep) => {
    const box = svg.querySelector(`[data-node-id="${step.focus[0]}"] rect`);
    if (!box) return;
    const r = box.getBoundingClientRect();
    const top = r.top - room.getBoundingClientRect().top + room.scrollTop - room.clientHeight * 0.28;
    room.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  };

  tags.forEach((tag) => gsap.set(tag, { opacity: 0 }));

  steps.forEach((step, i) => {
    const t0 = tl.duration();
    starts.push(t0);

    if (g.vertical) tl.call(scrollTo, [step], t0);
    moveCamera(frameFor(step, g), t0, i === 0 ? MOVE * 1.2 : MOVE);

    let flowEnd = t0 + FLOW_AT;
    step.flow?.forEach(([from, to], k) => {
      const path = svg.querySelector<SVGPathElement>(`[data-edge-path="${from}-${to}"]`);
      const tag = tags[k % tags.length];
      if (!path || !tag) return;
      const length = path.getTotalLength();
      const duration = Math.max(0.9, Math.min(2.4, length / BEAD_SPEED));
      const at = t0 + FLOW_AT + k * 0.12;
      const state = { p: 0 };
      const place = () => {
        const pt = path.getPointAtLength(state.p * length);
        tag.setAttribute('transform', `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})`);
        if (k === 0) label.textContent = step.payload ?? '';
      };
      tl.set(tag, { opacity: 1 }, at)
        .fromTo(state, { p: 0 }, { p: 1, duration, ease: 'power1.inOut', onUpdate: place, onStart: place }, at)
        .to(tag, { opacity: 0, duration: 0.35 }, at + duration + 0.25);
      flowEnd = Math.max(flowEnd, at + duration + 0.6);
    });

    const read = Math.max(3, step.caption.length * 0.052);
    tl.set({}, {}, Math.max(flowEnd, t0 + read));
  });

  // Ease back out to the whole system as the last caption finishes.
  moveCamera(IDENTITY, tl.duration(), 1.2);

  const total = tl.duration();
  return { tl, marks: starts.map((t) => t / total) };
}
