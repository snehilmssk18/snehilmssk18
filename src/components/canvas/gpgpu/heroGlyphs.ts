import {
  build,
  box,
  tube,
  sphere,
  cylSide,
  capY,
  cubic,
  lerp3,
  type GlyphCloud,
  type Part,
  type Vec3,
} from './careerGlyphs';

/* ============================================================================
   HERO GLYPHS — "these days"

   What the owner works on these days, as bead sculptures the hero sphere
   turns into, one at a time, glyph to glyph (owner's calls: no list, no
   glass shards, just the thing itself; the lines chosen for what an
   engineering hiring manager looks for). Built like the career glyphs: real
   3D forms, beads spread over their surfaces by area, each bead carrying its
   surface normal so it is lit as part of a solid.

     0 papers       an open book on a reading stand, pages turning
     1 workflows    an agent graph: input, two branches, a model, an
                    output, with packets running through it
     2 distributed  a load balancer fanning requests to a sharded cluster;
                    each shard lights as its request lands
     3 aws          three availability zones on a region's floor, servers
                    blinking, packets replicating over arcs between them
     4 latency      a latency histogram whose slow tail is cut down while
                    its p99 marker slides in, and back, on a loop
     5 orderflow    a footprint candle: bid and ask volume at each price,
                    churning, the imbalance flashing

   They are modelled in a canonical frame of radius ~0.55 and published at
   HERO_SCALE. In the field they are slot kinds 6..11 (6 + index): the
   simulation springs beads to the still, posed sculpture, and every moving
   part is applied at draw time (HERO_MOVE_GLSL in POINTS_VERTEX), the way
   the vault wheel turns: beads chasing a turning page or a sliding marker
   lag by their eagerness and smear it.

   Attr per bead: x = part tag, y = param 0..1, zw = octahedral normal.
   ========================================================================= */

export const NOW_KINDS = ['papers', 'workflows', 'distributed', 'aws', 'latency', 'orderflow'] as const;
export type NowKind = (typeof NOW_KINDS)[number];

/** Canonical units → field units: the size of an Experience glyph. */
export const HERO_SCALE = 3.9;
/** Slot kind of the first hero glyph; the rest follow in NOW_KINDS order. */
export const HERO_KIND = 6;

/* Part tags, local to each glyph (the shader reads them with the kind). */
export const NT = {
  // papers
  PAGE_LEFT: 1,
  PAGE_RIGHT: 2,
  PAGE_TURN: 3,
  INK: 4,
  COVER: 5,
  // workflows
  EDGE: 1,
  NODE: 2,
  MODEL: 3,
  // distributed
  LB: 1,
  ROUTE: 2,
  SHARD: 3,
  // aws
  SLAB: 1,
  ARC: 2,
  FLOOR: 3,
  // latency
  BAR: 1,
  MARKER: 2,
  AXIS: 3,
  // orderflow
  CANDLE: 1,
  BID: 2,
  ASK: 3,
} as const;

/* Shared layout, read by the shader through HERO_MOVE_GLSL. */
export const NOW = {
  book: { h: 0.6, w: 0.42, open: 0.62 },
  cluster: { shards: 4 },
  zones: { arcs: 3 },
  histogram: { base: -0.32, p99Slow: 0.32, p99Fast: -0.16 },
  footprint: { rows: 9, pitch: 0.09, anchor: 0.05 },
} as const;

/** Each glyph's pose, one mat3 per glyph. Both the simulation and the
    render pass read it, so it is part of the shared slot uniforms. */
export const HERO_POSE_GLSL = /* glsl */ `
  uniform mat3 uHeroPose[6];
  const float HERO_SCALE = ${HERO_SCALE.toFixed(4)};
  mat3 heroPose(float k) {
    mat3 m = uHeroPose[0];
    for (int i = 1; i < 6; i++) if (abs(float(i) - k) < 0.5) m = uHeroPose[i];
    return m;
  }
`;

/** The moving parts, in the glyph's canonical frame (render pass only).
    Needs GLYPH_GLSL (rotY, rotZ, isTag) before it. */
export const HERO_MOVE_GLSL = /* glsl */ `
  const float BOOK_OPEN = ${NOW.book.open.toFixed(4)};
  const float SHARDS = ${NOW.cluster.shards.toFixed(1)};
  const float ARCS = ${NOW.zones.arcs.toFixed(1)};
  const float HIST_BASE = ${NOW.histogram.base.toFixed(4)};
  const float P99_SLOW = ${NOW.histogram.p99Slow.toFixed(4)};
  const float P99_FAST = ${NOW.histogram.p99Fast.toFixed(4)};
  const float FOOT_ROWS = ${NOW.footprint.rows.toFixed(1)};
  const float FOOT_ANCHOR = ${NOW.footprint.anchor.toFixed(4)};
  const float HERO_PI = 3.14159265;

  float heroComet(float x) {
    return smoothstep(0.0, 0.05, x) * (1.0 - smoothstep(0.05, 0.22, x));
  }
  // Which of n paths a bead is on, and how far along it, from a param that
  // packs them end to end ((i + along) / n).
  vec2 heroPath(float param, float n) {
    float i = min(floor(param * n), n - 1.0);
    return vec2(i, param * n - i);
  }

  // Glyph k (0..5) at clock t: moves the canonical point p and its normal n,
  // and says how much of the part is glacial ink (tint) and lit (signal).
  void heroMove(float k, float tag, float param, float t,
                inout vec3 p, inout vec3 n, out float tint, out float signal) {
    tint = 0.0;
    signal = 0.0;
    if (k < 0.5) {
      // Papers: two pages always in flight over the spine, half a cycle apart.
      if (isTag(tag, 3.0)) {
        float e = smoothstep(0.12, 0.88, fract(t * 0.2 + param));
        float phi = mix(BOOK_OPEN + 0.03, HERO_PI - BOOK_OPEN - 0.03, e);
        p = rotY(p, -phi);
        n = rotY(n, -phi);
        if (n.z < 0.0) n = -n;
        signal = sin(e * HERO_PI) * 0.5;
      }
      if (isTag(tag, 4.0)) tint = 1.0;
      if (isTag(tag, 5.0)) tint = 0.35;
    } else if (k < 1.5) {
      // Workflows: a packet leaves the input, splits, meets in the model.
      float head = fract(t * 0.42);
      if (isTag(tag, 1.0)) {
        tint = 0.85;
        signal = heroComet(fract(head - param));
      }
      if (isTag(tag, 3.0)) {
        vec3 c = vec3(0.0, -0.12, 0.0);
        p = c + rotY(p - c, t * 0.55);
        n = rotY(n, t * 0.55);
        tint = 0.4;
        signal = 1.0 - smoothstep(0.0, 0.09, abs(head - 0.72));
      }
      if (isTag(tag, 2.0)) signal = (1.0 - smoothstep(0.0, 0.06, abs(head - 0.02))) * step(0.3, p.y);
    } else if (k < 2.5) {
      // Distributed: the balancer sends a request down each route in turn;
      // the shard it reaches lights as it lands.
      float run = t * 0.5;
      if (isTag(tag, 1.0)) {
        tint = 0.45;
        signal = 0.4 * (1.0 - smoothstep(0.0, 0.1, fract(run * SHARDS)));
      }
      if (isTag(tag, 2.0)) {
        vec2 e = heroPath(param, SHARDS);
        tint = 0.8;
        signal = heroComet(fract(fract(run + e.x / SHARDS) - e.y));
      }
      if (isTag(tag, 3.0)) {
        float head = fract(run + floor(param * (SHARDS - 1.0) + 0.5) / SHARDS);
        tint = 0.2;
        signal = 0.9 * (1.0 - smoothstep(0.0, 0.12, fract(head - 0.96)));
      }
    } else if (k < 3.5) {
      // AWS: three zones replicating to each other over arcs, their servers
      // blinking on their own beats.
      if (isTag(tag, 1.0)) {
        tint = 0.2;
        float beat = floor(t * 1.6 + param * 7.0);
        signal = 0.6 * step(0.78, fract(sin(param * 91.7 + beat * 13.1) * 43758.5453));
      }
      if (isTag(tag, 2.0)) {
        vec2 e = heroPath(param, ARCS);
        tint = 0.85;
        signal = heroComet(fract(fract(t * 0.36 + e.x / ARCS) - e.y));
      }
      if (isTag(tag, 3.0)) tint = 0.55;
    } else if (k < 4.5) {
      // Latency: an optimisation pass, on a loop. The slow tail is cut down
      // and the head grows as requests move into it; the p99 marker slides
      // in with it, holds, and the pass resets.
      float cyc = fract(t * 0.1);
      float opt = smoothstep(0.08, 0.45, cyc) * (1.0 - smoothstep(0.82, 0.98, cyc));
      if (isTag(tag, 1.0)) {
        float tailPart = smoothstep(0.25, 0.6, param);
        float headPart = 1.0 - smoothstep(0.05, 0.3, param);
        float scale = mix(1.0, 0.2, opt * tailPart) * (1.0 + 0.45 * opt * headPart);
        scale *= 1.0 + 0.03 * sin(t * 2.0 + param * 20.0);
        p.y = HIST_BASE + (p.y - HIST_BASE) * scale;
        tint = 0.85 * tailPart;
        signal = 0.4 * opt * headPart;
      }
      if (isTag(tag, 2.0)) {
        p.x += (P99_FAST - P99_SLOW) * opt;
        tint = 0.9;
        signal = 0.6 * opt;
      }
      if (isTag(tag, 3.0)) tint = 0.3;
    } else {
      // Order flow: volume at each price churns; one level at a time flashes
      // as the imbalance, walking up and down the candle.
      if (isTag(tag, 2.0) || isTag(tag, 3.0)) {
        float side = isTag(tag, 2.0) ? -1.0 : 1.0;
        float r = param * (FOOT_ROWS - 1.0);
        float size = 1.0 + 0.24 * sin(t * 1.05 + r * 1.9 + side * 2.0) + 0.1 * sin(t * 2.3 + r * 3.7 + side);
        float anchor = side * FOOT_ANCHOR;
        p.x = anchor + (p.x - anchor) * size;
        if (side < 0.0) tint = 0.85;
        float walk = t * 0.55;
        float row = mod(floor(walk), FOOT_ROWS * 2.0 - 2.0);
        row = row < FOOT_ROWS ? row : FOOT_ROWS * 2.0 - 2.0 - row;
        signal = (1.0 - step(0.5, abs(r - row))) * sin(fract(walk) * HERO_PI) * (side > 0.0 ? 0.7 : 0.4);
      } else {
        tint = 0.3;
      }
    }
  }
`;

/* --- Extra samplers ------------------------------------------------------ */

/** A flat rectangle: origin + a·u + b·v, a and b in 0..1. */
function quad(o: Vec3, u: Vec3, v: Vec3, n: Vec3, tag: number, param = 0, ink = 1): Part {
  const area = Math.hypot(...cross(u, v));
  return {
    weight: area * ink,
    tag,
    sample: (rand) => {
      const a = rand();
      const b = rand();
      return {
        p: [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b],
        n,
        param,
      };
    },
  };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** The same part with its param set (a level's row, a leaf's index). */
function withParam(part: Part, param: number): Part {
  return { ...part, sample: (rand) => ({ ...part.sample(rand), param }) };
}

/* --- 0 · papers ---------------------------------------------------------- */

/** One leaf of the open book, at angle `phi` about the spine (the y axis):
    0 lies flat to the right, PI flat to the left, PI/2 towards the viewer. */
function leaf(phi: number, tag: number, param = 0, ink = 1): Part {
  const { h, w } = NOW.book;
  const d: Vec3 = [Math.cos(phi) * w, 0, Math.sin(phi) * w];
  const n: Vec3 = [-Math.sin(phi), 0, Math.cos(phi)];
  // Face the viewer whichever side of the spine the leaf is on.
  const nf: Vec3 = n[2] < 0 ? [-n[0], 0, -n[2]] : n;
  return quad([0, -h / 2, 0], d, [0, h, 0], nf, tag, param, ink);
}

function papersCloud(count: number): GlyphCloud {
  const { open, h, w } = NOW.book;
  const parts: Part[] = [];
  // Each half is a block of pages fanned a little: a book, not a card.
  // Kept thin: a deep fan of pages filled the V in and read as a block.
  for (let i = 0; i < 2; i++) {
    parts.push(leaf(open + i * 0.05, NT.PAGE_RIGHT, 0, 0.8));
    parts.push(leaf(Math.PI - open - i * 0.05, NT.PAGE_LEFT, 0, 0.8));
  }
  // Covers, a shade heavier, behind both blocks (outside the V).
  parts.push(leaf(open - 0.05, NT.COVER, 0, 0.9));
  parts.push(leaf(Math.PI - open + 0.05, NT.COVER, 0, 0.9));
  // The pages in flight: canonical, lying flat to the right; the shader
  // turns them over the spine, two at a time half a cycle apart.
  parts.push(leaf(0, NT.PAGE_TURN, 0, 0.75));
  parts.push(leaf(0, NT.PAGE_TURN, 0.5, 0.75));
  // Lines of text on the two open pages, a hair proud of the paper.
  for (const side of [open + 0.06, Math.PI - open - 0.06]) {
    const d: Vec3 = [Math.cos(side), 0, Math.sin(side)];
    const n: Vec3 = [-Math.sin(side), 0, Math.cos(side)];
    const nf: Vec3 = n[2] < 0 ? [-n[0], 0, -n[2]] : n;
    for (let r = 0; r < 7; r++) {
      const y = h / 2 - 0.1 - r * 0.068;
      const len = r === 6 ? 0.5 : r % 3 === 2 ? 0.72 : 0.84;
      const a = 0.08 * w;
      const o: Vec3 = [d[0] * a + nf[0] * 0.006, y, d[2] * a + nf[2] * 0.006];
      const u: Vec3 = [d[0] * w * 0.8 * len, 0, d[2] * w * 0.8 * len];
      parts.push(quad(o, u, [0, 0.016, 0], nf, NT.INK, 0, 3.2));
    }
  }
  return build(parts, count, 401);
}

/* --- 1 · workflows ------------------------------------------------------- */

function workflowsCloud(count: number): GlyphCloud {
  const parts: Part[] = [];
  const input: Vec3 = [0, 0.46, 0];
  const left: Vec3 = [-0.27, 0.17, 0.06];
  const right: Vec3 = [0.27, 0.17, -0.06];
  const model: Vec3 = [0, -0.12, 0];
  const out: Vec3 = [0, -0.44, 0];
  // Edges carry one param end to end through the graph, so a packet leaves
  // the input, splits, meets itself in the model and arrives at the output.
  const edge = (a: Vec3, b: Vec3, p0: number, p1: number) => {
    const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    return tube(cubic(a, [a[0], mid[1], a[2]], [b[0], mid[1], b[2]], b), 0.013, NT.EDGE, p0, p1, 1.4);
  };
  parts.push(edge(input, left, 0, 0.36));
  parts.push(edge(input, right, 0, 0.36));
  parts.push(edge(left, model, 0.36, 0.7));
  parts.push(edge(right, model, 0.36, 0.7));
  parts.push(tube(lerp3(model, out), 0.013, NT.EDGE, 0.7, 1, 1.4));
  for (const p of [input, left, right, out]) parts.push(sphere(p, 0.062, NT.NODE));
  // The model: a cube, turning slowly on its own (in the shader).
  parts.push(box(model, [0.15, 0.15, 0.15], NT.MODEL, 1.2));
  return build(parts, count, 409);
}

/* --- 2 · distributed ---------------------------------------------------- */

function distributedCloud(count: number): GlyphCloud {
  const n = NOW.cluster.shards;
  const lb: Vec3 = [0, 0.4, 0];
  const parts: Part[] = [box(lb, [0.32, 0.07, 0.22], NT.LB, 1.2)];
  for (let e = 0; e < n; e++) {
    const x = (e - (n - 1) / 2) * 0.27;
    const z = -Math.abs(x) * 0.25;
    const shard = e / (n - 1);
    // Each shard a small database: three discs, as the icon draws it.
    for (let d = 0; d < 3; d++) {
      const yc = -0.14 - d * 0.105;
      parts.push(withParam(cylSide([x, yc, z], 0.085, 0.075, NT.SHARD), shard));
      parts.push(withParam(capY([x, yc + 0.0375, z], 0.085, 1, NT.SHARD, 0.8), shard));
    }
    // Its route, from under the balancer down to its top disc.
    parts.push(
      tube(cubic([x * 0.25, lb[1] - 0.035, 0], [x * 0.25, 0.2, 0], [x, 0.12, z], [x, -0.1, z]), 0.011, NT.ROUTE, e / n, (e + 1) / n, 1.4),
    );
  }
  return build(parts, count, 409);
}

/* --- 3 · aws ------------------------------------------------------------- */

const ZONES: Vec3[] = [
  [-0.36, 0, 0.05],
  [0, 0, -0.08],
  [0.36, 0, 0.05],
];

function awsCloud(count: number): GlyphCloud {
  const parts: Part[] = [];
  ZONES.forEach(([x, , z], a) => {
    for (let s = 0; s < 3; s++) {
      parts.push(withParam(box([x, -0.2 + s * 0.075, z], [0.24, 0.045, 0.2], NT.SLAB), (a * 3 + s) / 8));
    }
  });
  // The region's floor: an outline under all three zones.
  const y = -0.27;
  const corners: Vec3[] = [
    [-0.56, y, -0.22],
    [0.56, y, -0.22],
    [0.56, y, 0.22],
    [-0.56, y, 0.22],
  ];
  corners.forEach((c, i) => parts.push(tube(lerp3(c, corners[(i + 1) % 4]), 0.008, NT.FLOOR, 0, 1, 1.4)));
  // Replication: an arc between each pair of zones, the far pair higher.
  const pairs: [number, number, number][] = [
    [0, 1, 0.34],
    [1, 2, 0.34],
    [0, 2, 0.56],
  ];
  pairs.forEach(([from, to, lift], i) => {
    const a = ZONES[from];
    const b = ZONES[to];
    parts.push(
      tube(cubic([a[0], -0.03, a[2]], [a[0], lift, a[2]], [b[0], lift, b[2]], [b[0], -0.03, b[2]]), 0.01, NT.ARC, i / 3, (i + 1) / 3, 1.4),
    );
  });
  return build(parts, count, 419);
}

/* --- 4 · latency --------------------------------------------------------- */

/** Bar heights, fastest bucket first: a peak near the head, a long tail. */
const HIST = [0.16, 0.42, 0.55, 0.5, 0.4, 0.31, 0.25, 0.2, 0.16, 0.14, 0.12, 0.11, 0.1];

function latencyCloud(count: number): GlyphCloud {
  const { base, p99Slow } = NOW.histogram;
  const parts: Part[] = [];
  HIST.forEach((h, i) => {
    const x = -0.48 + i * 0.08;
    parts.push(withParam(box([x, base + h / 2, 0], [0.055, h, 0.1], NT.BAR), i / (HIST.length - 1)));
  });
  parts.push(tube(lerp3([-0.54, base - 0.012, 0], [0.54, base - 0.012, 0]), 0.009, NT.AXIS, 0, 1, 1.2));
  // The p99 marker: a thin post with a bead on top, over the tail.
  parts.push(tube(lerp3([p99Slow, base, 0.07], [p99Slow, 0.26, 0.07]), 0.008, NT.MARKER, 0, 1, 1.6));
  parts.push(sphere([p99Slow, 0.28, 0.07], 0.03, NT.MARKER));
  return build(parts, count, 431);
}

/* --- 5 · orderflow ------------------------------------------------------- */

/** Resting volume per level, bottom to top: bids heavy low, asks high. */
const FOOT_BID = [0.32, 0.38, 0.3, 0.26, 0.4, 0.22, 0.18, 0.2, 0.12];
const FOOT_ASK = [0.12, 0.16, 0.2, 0.24, 0.18, 0.36, 0.3, 0.38, 0.28];

function orderflowCloud(count: number): GlyphCloud {
  const { rows, pitch, anchor } = NOW.footprint;
  const parts: Part[] = [
    // The candle: a body over most of the range, a wick through it.
    box([0, 0.02, 0], [0.06, 0.46, 0.06], NT.CANDLE, 1.3),
    tube(lerp3([0, -0.4, 0], [0, 0.42, 0]), 0.011, NT.CANDLE, 0, 1, 1.2),
  ];
  for (let r = 0; r < rows; r++) {
    const y = (r - (rows - 1) / 2) * pitch;
    const param = r / (rows - 1);
    const bid = FOOT_BID[r];
    const ask = FOOT_ASK[r];
    parts.push(withParam(box([-anchor - bid / 2, y, 0], [bid, 0.04, 0.05], NT.BID), param));
    parts.push(withParam(box([anchor + ask / 2, y, 0], [ask, 0.04, 0.05], NT.ASK), param));
  }
  return build(parts, count, 431);
}

function canonicalCloud(kind: NowKind, count: number): GlyphCloud {
  switch (kind) {
    case 'papers':
      return papersCloud(count);
    case 'workflows':
      return workflowsCloud(count);
    case 'distributed':
      return distributedCloud(count);
    case 'aws':
      return awsCloud(count);
    case 'latency':
      return latencyCloud(count);
    case 'orderflow':
      return orderflowCloud(count);
  }
}

/** Distance along a Hilbert curve over an n×n grid (n a power of two). */
function hilbert(n: number, x: number, y: number) {
  let d = 0;
  for (let s = n >> 1; s > 0; s >>= 1) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return d;
}

/** A hero glyph at field size (canonical × HERO_SCALE), its beads in
    Hilbert order over the picture plane. Every hero glyph is ordered the
    same way, so bead i sits in the same region of each, and glyph to glyph
    every bead only moves to the matching part of the next shape: the form
    converts directly instead of dissolving into a cloud between the two
    (owner's call), as unrelated random places did. */
export function heroCloud(kind: NowKind, count: number): GlyphCloud {
  const cloud = canonicalCloud(kind, count);
  const N = 1024;
  const cell = (v: number) => Math.min(N - 1, Math.max(0, Math.floor(((v + 0.62) / 1.24) * N)));
  const keys = new Float64Array(count);
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    keys[i] = hilbert(N, cell(cloud.position[i * 4]), cell(cloud.position[i * 4 + 1]));
    order[i] = i;
  }
  order.sort((a, b) => keys[a] - keys[b]);
  const position = new Float32Array(count * 4);
  const attr = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const o = order[i] * 4;
    position[i * 4] = cloud.position[o] * HERO_SCALE;
    position[i * 4 + 1] = cloud.position[o + 1] * HERO_SCALE;
    position[i * 4 + 2] = cloud.position[o + 2] * HERO_SCALE;
    position[i * 4 + 3] = 1;
    attr.set(cloud.attr.subarray(o, o + 4), i * 4);
  }
  return { position, attr };
}

/** Each glyph's 3/4 pose: yaw, pitch, roll. */
export const HERO_POSE: Record<NowKind, [number, number, number]> = {
  // Face tilted up at the viewer, as on a reading stand (owner's call).
  papers: [-0.3, -0.38, 0],
  workflows: [-0.35, 0.18, 0],
  distributed: [-0.35, 0.22, 0],
  aws: [-0.4, 0.42, 0],
  latency: [-0.32, 0.12, 0],
  orderflow: [-0.4, 0.14, 0],
};
