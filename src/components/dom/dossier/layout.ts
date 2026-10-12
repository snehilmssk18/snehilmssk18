import type { ArchNode, Architecture } from '@/config/content';

/* ============================================================================
   DOSSIER LAYOUT

   Grid → coordinates. Nothing in a project's architecture is authored in
   pixels: nodes carry a lane (`col`) and a `row`, and this file places them.

   Two layouts from one graph, both drawn whole and scaled to fit:

   - Across (desktop): lanes are columns left to right, rows stack inside
     them, edges are curves between columns, and return routes run under the
     whole diagram.
   - Bands (phones): the same diagram on its side, lanes as bands down the
     screen, so it fits a portrait screen in one view; pinch to zoom.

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
  /** Flow runs top to bottom (the phone bands), not left to right. */
  vertical: boolean;
  width: number;
  height: number;
  nodes: PlacedNode[];
  lanes: LaneMark[];
  edges: PlacedEdge[];
  /** Baselines inside a node, from its top: label with and without a sub. */
  text: { label: number; labelSolo: number; sub: number };
};

export function layout(arch: Architecture, phone: boolean): Geometry {
  return phone ? bands(arch) : across(arch);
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

/* --- Bands (phones) ------------------------------------------------------ */

/* The across diagram turned on its side for a portrait screen: each lane is
   a band down the page and its rows sit side by side inside it, so the
   whole system is roughly square and fits one phone screen (owner's call:
   the architecture in a single view, zoomed by pinching for detail). Flow
   runs top to bottom between bands; a lane to the left of a node becomes a
   band above it. Return routes run down the right-hand margin. */

const BAND_NODE_W = 204;
const BAND_COL_GAP = 40;
const BAND_SIDE = 26;
const BAND_RIGHT = 46;
const BAND_LABEL = 30;
const BAND_GAP = 64;
const BAND_TOP = 8;
/** How far a same-band bracket drops below its band. */
const BAND_BRACKET = 20;

function bands(arch: Architecture): Geometry {
  const spec = hasLive(arch) ? ACROSS.live : ACROSS.plain;
  const cols = Math.max(...arch.nodes.map((n) => n.row)) + 1;
  const width = BAND_SIDE + cols * BAND_NODE_W + (cols - 1) * BAND_COL_GAP + BAND_RIGHT;
  const bandTop = (lane: number) => BAND_TOP + lane * (BAND_LABEL + spec.h + BAND_GAP);

  const byId: Record<string, PlacedNode> = {};
  const nodes = arch.nodes.map((node) => {
    const placed: PlacedNode = {
      ...node,
      w: BAND_NODE_W,
      h: spec.h,
      x: BAND_SIDE + node.row * (BAND_NODE_W + BAND_COL_GAP) + BAND_NODE_W / 2,
      y: bandTop(node.col) + BAND_LABEL,
    };
    if (spec.strip && node.live) placed.strip = stripOf(placed, spec.strip.top, spec.strip.h);
    byId[node.id] = placed;
    return placed;
  });

  const lastLane = arch.lanes.length - 1;
  const height = bandTop(lastLane) + BAND_LABEL + spec.h + BAND_BRACKET + 16;

  const lanes: LaneMark[] = arch.lanes.map((label, i) => ({
    label,
    x: BAND_SIDE,
    y: bandTop(i) + 20,
    anchor: 'start',
    rule:
      i > 0
        ? { x1: BAND_SIDE, y1: bandTop(i) - BAND_GAP / 2 + 8, x2: width - BAND_RIGHT, y2: bandTop(i) - BAND_GAP / 2 + 8 }
        : undefined,
  }));

  const edges: PlacedEdge[] = [];
  arch.edges.forEach((edge) => {
    const a = byId[edge.from];
    const b = byId[edge.to];
    if (!a || !b) return;
    const feedback = !!edge.feedback;
    const sameBand = a.col === b.col;
    const lo = Math.min(a.row, b.row);
    const hi = Math.max(a.row, b.row);
    const blocked = sameBand && arch.nodes.some((n) => n.col === a.col && n.row > lo && n.row < hi);

    let d: string;
    let lx = (a.x + b.x) / 2;
    let ly: number;
    if (sameBand && (feedback || blocked)) {
      // Under the band: out of the source's foot and up into the target's.
      const foot = a.y + a.h;
      const out = foot + BAND_BRACKET;
      const r = 10;
      const dir = b.x > a.x ? 1 : -1;
      d = [
        `M ${a.x} ${foot}`,
        `L ${a.x} ${out - r}`,
        `Q ${a.x} ${out} ${a.x + dir * r} ${out}`,
        `L ${b.x - dir * r} ${out}`,
        `Q ${b.x} ${out} ${b.x} ${out - r}`,
        `L ${b.x} ${foot}`,
      ].join(' ');
      ly = out + 12;
    } else if (sameBand) {
      // Neighbours in a band: straight across between the facing sides.
      const right = b.x > a.x;
      const y = a.y + a.h / 2;
      d = `M ${right ? a.x + a.w / 2 : a.x - a.w / 2} ${y} L ${right ? b.x - b.w / 2 : b.x + b.w / 2} ${y}`;
      ly = y - 8;
    } else if (feedback) {
      // A return between bands: down (or up) the right-hand margin.
      const ay = a.y + a.h / 2;
      const by = b.y + b.h / 2;
      const ax = a.x + a.w / 2;
      const bx = b.x + b.w / 2;
      const rail = width - BAND_RIGHT / 2;
      const r = 12;
      const dir = by > ay ? 1 : -1;
      d = [
        `M ${ax} ${ay}`,
        `L ${rail - r} ${ay}`,
        `Q ${rail} ${ay} ${rail} ${ay + dir * r}`,
        `L ${rail} ${by - dir * r}`,
        `Q ${rail} ${by} ${rail - r} ${by}`,
        `L ${bx} ${by}`,
      ].join(' ');
      lx = rail - 6;
      ly = (ay + by) / 2;
    } else {
      // Between bands: from the foot of one into the head of the next (or
      // the reverse, for a band above).
      const down = b.col > a.col;
      const sy = down ? a.y + a.h : a.y;
      const ey = down ? b.y : b.y + b.h;
      const dy = (ey - sy) * 0.5;
      d = `M ${a.x} ${sy} C ${a.x} ${sy + dy}, ${b.x} ${ey - dy}, ${b.x} ${ey}`;
      ly = (sy + ey) / 2 + 4;
    }

    edges.push({
      key: `${edge.from}-${edge.to}`,
      from: edge.from,
      to: edge.to,
      d,
      feedback,
      // A label on a margin rail or a bracket has no room; the inspector
      // and the walkthrough carry it.
      label: feedback || blocked ? undefined : edge.label,
      lx,
      ly,
    });
  });

  return { vertical: true, width, height, nodes, lanes, edges, text: spec.text };
}
