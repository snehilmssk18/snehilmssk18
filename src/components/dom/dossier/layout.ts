import type { ArchNode, Architecture } from '@/config/content';

/* ============================================================================
   DOSSIER LAYOUT

   Grid → coordinates. Nothing in a project's architecture is authored in
   pixels: nodes carry a lane (`col`) and a `row`, and this file places them.

   Two layouts from one graph:

   - Across (desktop): lanes are columns left to right, rows stack inside
     them, edges are curves between columns, and return routes run under the
     whole diagram.
   - Down (phones): one column, lane by lane, rows in order. A sideways
     diagram would need panning at 390 px, so edges become arcs in the left
     gutter (an arc diagram: a longer arc nests outside a shorter one it
     overlaps) and return routes arc in the right gutter, dashed.

   The renderer only ever reads the Geometry, never the mode.
   ========================================================================= */

export type Box = { x: number; y: number; w: number; h: number };

/** `strip`: where the node's live readout draws, when the project has them. */
export type PlacedNode = ArchNode & Box & { strip?: Box };

export type LaneMark = {
  label: string;
  x: number;
  y: number;
  anchor: 'middle' | 'start';
  rule?: { x1: number; y1: number; x2: number; y2: number };
};

export type PlacedEdge = {
  key: string;
  from: string;
  to: string;
  d: string;
  feedback: boolean;
  label?: string;
  lx: number;
  ly: number;
};

export type Geometry = {
  vertical: boolean;
  width: number;
  height: number;
  nodes: PlacedNode[];
  lanes: LaneMark[];
  edges: PlacedEdge[];
  /** Baselines inside a node, from its top: label with and without a sub. */
  text: { label: number; labelSolo: number; sub: number };
};

export function layout(arch: Architecture, vertical: boolean): Geometry {
  return vertical ? down(arch) : across(arch);
}

/* --- Across -------------------------------------------------------------- */

const VIEW_W = 1240;
const HEAD_Y = 30;
const FEEDBACK_Y_PAD = 46;

/* Node size and spacing, plain and with a live readout strip under the
   label. A project with readouts gets the taller boxes throughout, so the
   rows stay aligned. */
const ACROSS = {
  plain: { h: 74, rowY: 104, rowGap: 134, text: { label: 30, labelSolo: 43, sub: 50 }, strip: null },
  live: { h: 96, rowY: 96, rowGap: 142, text: { label: 28, labelSolo: 38, sub: 46 }, strip: { top: 60, h: 22 } },
} as const;

const hasLive = (arch: Architecture) => arch.nodes.some((n) => n.live);

/** The strip inside a node box: inset to the label's left edge. */
function stripOf(box: Box, top: number, h: number): Box {
  return { x: box.x - box.w / 2 + 18, y: box.y + top, w: box.w - 36, h };
}

function across(arch: Architecture): Geometry {
  const colWidth = VIEW_W / arch.lanes.length;
  const nodeW = colWidth - 60;
  const spec = hasLive(arch) ? ACROSS.live : ACROSS.plain;

  const byId: Record<string, PlacedNode> = {};
  const nodes = arch.nodes.map((node) => {
    const placed: PlacedNode = {
      ...node,
      w: nodeW,
      h: spec.h,
      x: node.col * colWidth + colWidth / 2,
      y: spec.rowY + node.row * spec.rowGap,
    };
    if (spec.strip && node.live) placed.strip = stripOf(placed, spec.strip.top, spec.strip.h);
    byId[node.id] = placed;
    return placed;
  });

  const maxRow = Math.max(...arch.nodes.map((n) => n.row));
  const feedbackY = spec.rowY + maxRow * spec.rowGap + spec.h + FEEDBACK_Y_PAD;
  // Extra room under the feedback lane so return routes are not clipped.
  const height = feedbackY + 42;

  const lanes: LaneMark[] = arch.lanes.map((label, i) => ({
    label,
    x: i * colWidth + colWidth / 2,
    y: HEAD_Y,
    anchor: 'middle',
    rule: i > 0 ? { x1: i * colWidth, y1: HEAD_Y + 14, x2: i * colWidth, y2: height - 12 } : undefined,
  }));

  const edges: PlacedEdge[] = [];
  arch.edges.forEach((edge) => {
    const a = byId[edge.from];
    const b = byId[edge.to];
    if (!a || !b) return;
    const feedback = !!edge.feedback;
    // A same-lane edge that would pass behind a node in between.
    const lo = Math.min(a.row, b.row);
    const hi = Math.max(a.row, b.row);
    const blocked =
      !feedback && a.col === b.col && arch.nodes.some((n) => n.col === a.col && n.row > lo && n.row < hi);
    edges.push({
      key: `${edge.from}-${edge.to}`,
      from: edge.from,
      to: edge.to,
      d: blocked ? bracketPath(a, b) : acrossPath(a, b, feedback, feedbackY),
      feedback,
      // A bracket runs in the gap between lanes, too narrow for a label; the
      // inspector and the walkthrough carry it instead.
      label: blocked ? undefined : edge.label,
      lx: (a.x + b.x) / 2,
      ly: (feedback ? feedbackY - 10 : (a.y + b.y) / 2 + spec.h / 2) - 8,
    });
  });

  return { vertical: false, width: VIEW_W, height, nodes, lanes, edges, text: spec.text };
}

function acrossPath(a: PlacedNode, b: PlacedNode, feedback: boolean, feedbackY: number) {
  const ay = a.y + a.h / 2;
  const by = b.y + b.h / 2;

  if (feedback) {
    const ax = a.x;
    const bx = b.x;
    const r = 14;

    /* Same lane: a route under the diagram would run straight back up its
       own path and draw nothing. Bracket it out to the left instead. */
    if (Math.abs(bx - ax) < 1) {
      const edge = ax - a.w / 2;
      const out = edge - a.w * 0.34;
      return [
        `M ${edge} ${ay}`,
        `L ${out + r} ${ay}`,
        `Q ${out} ${ay} ${out} ${ay - r}`,
        `L ${out} ${by + r}`,
        `Q ${out} ${by} ${out + r} ${by}`,
        `L ${edge} ${by}`,
      ].join(' ');
    }

    // Different lanes: run the return underneath, clear of every node.
    const dir = bx < ax ? -1 : 1;
    return [
      `M ${ax} ${a.y + a.h}`,
      `L ${ax} ${feedbackY - r}`,
      `Q ${ax} ${feedbackY} ${ax + dir * r} ${feedbackY}`,
      `L ${bx - dir * r} ${feedbackY}`,
      `Q ${bx} ${feedbackY} ${bx} ${feedbackY - r}`,
      `L ${bx} ${b.y + b.h}`,
    ].join(' ');
  }

  if (a.col === b.col) {
    // Same lane: straight drop (or climb) between stacked nodes.
    const down = b.y > a.y;
    return `M ${a.x} ${down ? a.y + a.h : a.y} L ${b.x} ${down ? b.y : b.y + b.h}`;
  }

  // Leave from the side facing the target: a lane to the left is reached
  // from the left edge, or the curve would cut back through both boxes.
  const back = b.col < a.col;
  const sx = back ? a.x - a.w / 2 : a.x + a.w / 2;
  const ex = back ? b.x + b.w / 2 : b.x - b.w / 2;
  const dx = (ex - sx) * 0.55;

  return `M ${sx} ${ay} C ${sx + dx} ${ay}, ${ex - dx} ${by}, ${ex} ${by}`;
}

/** How far a bracketed same-lane edge stands out from the boxes. */
const BRACKET = 22;

/* Same lane, with a node in between: out of the source's right edge, down
   (or up) clear of the lane, and back into the target's right edge. */
function bracketPath(a: PlacedNode, b: PlacedNode) {
  const ay = a.y + a.h / 2;
  const by = b.y + b.h / 2;
  const edge = a.x + a.w / 2;
  const out = edge + BRACKET;
  const r = 12;
  const dir = by > ay ? 1 : -1;
  return [
    `M ${edge} ${ay}`,
    `L ${out - r} ${ay}`,
    `Q ${out} ${ay} ${out} ${ay + dir * r}`,
    `L ${out} ${by - dir * r}`,
    `Q ${out} ${by} ${out - r} ${by}`,
    `L ${edge} ${by}`,
  ].join(' ');
}

/* --- Down ---------------------------------------------------------------- */

const DOWN_W = 360;
const GUTTER_L = 72;
const GUTTER_R = 34;
const DOWN = {
  plain: { h: 64, text: { label: 27, labelSolo: 38, sub: 46 }, strip: null },
  live: { h: 88, text: { label: 27, labelSolo: 38, sub: 46 }, strip: { top: 58, h: 20 } },
} as const;
const DOWN_GAP = 12;
const LANE_HEAD = 34;
const LANE_GAP = 20;
/** Arc reach: the first level and each one outside it. */
const ARC_BASE = 10;
const ARC_STEP = 9;
/** How far from a box's middle its outermost arc port sits. */
const PORT_SPREAD = 18;

function down(arch: Architecture): Geometry {
  const w = DOWN_W - GUTTER_L - GUTTER_R;
  const x = GUTTER_L + w / 2;
  const spec = hasLive(arch) ? DOWN.live : DOWN.plain;

  const byId: Record<string, PlacedNode> = {};
  const nodes: PlacedNode[] = [];
  const lanes: LaneMark[] = [];

  let y = 8;
  arch.lanes.forEach((label, lane) => {
    if (lane > 0) y += LANE_GAP;
    lanes.push({
      label,
      x: GUTTER_L,
      y: y + 18,
      anchor: 'start',
      rule: lane > 0 ? { x1: GUTTER_L, y1: y - LANE_GAP / 2, x2: DOWN_W - GUTTER_R, y2: y - LANE_GAP / 2 } : undefined,
    });
    y += LANE_HEAD;

    arch.nodes
      .filter((n) => n.col === lane)
      .sort((p, q) => p.row - q.row)
      .forEach((node) => {
        const placed: PlacedNode = { ...node, w, h: spec.h, x, y };
        if (spec.strip && node.live) placed.strip = stripOf(placed, spec.strip.top, spec.strip.h);
        byId[node.id] = placed;
        nodes.push(placed);
        y += spec.h + DOWN_GAP;
      });
  });
  const height = y - DOWN_GAP + 12;

  /* Arc levels per gutter: shortest arcs first, each one level outside any
     already placed arc it overlaps, so nested arcs never cross. */
  type Span = { lo: number; hi: number; level: number };
  const placedSpans: Record<'left' | 'right', Span[]> = { left: [], right: [] };
  const maxLevel = {
    left: Math.floor((GUTTER_L - 8 - ARC_BASE) / ARC_STEP) + 1,
    right: Math.floor((GUTTER_R - 6 - ARC_BASE) / ARC_STEP) + 1,
  };

  const candidates = arch.edges
    .map((edge) => ({ edge, a: byId[edge.from], b: byId[edge.to] }))
    .filter((c): c is { edge: (typeof arch.edges)[number]; a: PlacedNode; b: PlacedNode } => !!c.a && !!c.b)
    .map((c) => ({ ...c, ya: c.a.y + c.a.h / 2, yb: c.b.y + c.b.h / 2 }))
    .sort((p, q) => Math.abs(p.ya - p.yb) - Math.abs(q.ya - q.yb));

  const arcs = candidates.map(({ edge, a, b, ya, yb }) => {
    const feedback = !!edge.feedback;
    const side: 'left' | 'right' = feedback ? 'right' : 'left';
    const lo = Math.min(ya, yb);
    const hi = Math.max(ya, yb);
    const below = placedSpans[side].filter((s) => s.lo < hi && lo < s.hi);
    const level = Math.min(maxLevel[side], 1 + Math.max(0, ...below.map((s) => s.level)));
    placedSpans[side].push({ lo, hi, level });
    return { edge, a, b, ya, yb, side, level, offA: 0, offB: 0 };
  });

  /* Ports: where several arcs meet one box they attach at different heights
     along its edge, ordered by where their other end is, so they fan out
     instead of all leaving through one point. */
  const ports = new Map<string, { arc: (typeof arcs)[number]; end: 'a' | 'b'; other: number }[]>();
  arcs.forEach((arc) => {
    (['a', 'b'] as const).forEach((end) => {
      const key = `${arc[end].id}:${arc.side}`;
      const list = ports.get(key) ?? [];
      list.push({ arc, end, other: end === 'a' ? arc.yb : arc.ya });
      ports.set(key, list);
    });
  });
  ports.forEach((list) => {
    list.sort((p, q) => p.other - q.other);
    list.forEach((port, k) => {
      const off = list.length === 1 ? 0 : -PORT_SPREAD + (2 * PORT_SPREAD * k) / (list.length - 1);
      if (port.end === 'a') port.arc.offA = off;
      else port.arc.offB = off;
    });
  });

  const edges: PlacedEdge[] = arcs.map(({ edge, ya, yb, side, level, offA, offB }) => {
    const feedback = side === 'right';
    const reach = ARC_BASE + (level - 1) * ARC_STEP;
    // A cubic with both handles out at c reaches 0.75c: aim the handles past the reach.
    const c = reach / 0.75;
    const x0 = feedback ? DOWN_W - GUTTER_R : GUTTER_L;
    const xc = feedback ? x0 + c : x0 - c;
    const y0 = ya + offA;
    const y1 = yb + offB;

    return {
      key: `${edge.from}-${edge.to}`,
      from: edge.from,
      to: edge.to,
      d: `M ${x0} ${y0} C ${xc} ${y0}, ${xc} ${y1}, ${x0} ${y1}`,
      feedback,
      // No room for labels in a gutter; the walkthrough and inspector carry them.
      label: undefined,
      lx: 0,
      ly: 0,
    };
  });

  return { vertical: true, width: DOWN_W, height, nodes, lanes, edges, text: spec.text };
}
