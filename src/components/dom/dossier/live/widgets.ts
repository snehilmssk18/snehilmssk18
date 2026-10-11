import type { LiveKind } from '@/config/content';
import { applyUpdate, fill, price, requote, sampleHalf, sampleMicro, signed } from './market';
import { decay, el, series, type Ctx, type Widget } from './draw';
import { AI_WIDGETS } from './widgetsAi';
import { ROOM_WIDGETS } from './widgetsRoom';
import styles from './Live.module.css';

export type { Widget } from './draw';

/* ============================================================================
   READOUTS

   One small imperative drawing per LiveKind, built into the node's strip
   (an SVG group, in view units) and driven every frame by useLive. They
   never touch React: each holds its own elements and writes attributes.

   `onIn(from)` runs when a packet bead arrives at the node, `onOut(to)` when
   one of the node's own beads arrives downstream. That is where the market
   changes, so what a readout shows is always what just flowed in.
   ========================================================================= */

/* --- Venue Feed: updates streaming in at an uneven rate ------------------ */

function ticks({ host, box }: Ctx): Widget {
  const cy = box.y + box.h / 2;
  el(host, 'line', { x1: box.x, y1: cy, x2: box.x + box.w, y2: cy }, styles.track);
  const pool = Array.from({ length: 16 }, () => ({
    dot: el(host, 'circle', { r: 1.8, cx: box.x, cy, opacity: 0 }, styles.dot),
    p: -1,
    dy: 0,
  }));
  return {
    frame(dt, venueTicks) {
      for (let n = 0; n < venueTicks; n++) {
        const free = pool.find((d) => d.p < 0);
        if (free) {
          free.p = 0;
          free.dy = (Math.random() - 0.5) * box.h * 0.6;
        }
      }
      pool.forEach((d) => {
        if (d.p < 0) return;
        d.p += dt / 1.6;
        if (d.p >= 1) {
          d.p = -1;
          d.dot.setAttribute('opacity', '0');
          return;
        }
        const s = Math.min(1, d.p / 0.12, (1 - d.p) / 0.12);
        d.dot.setAttribute('cx', (box.x + d.p * box.w).toFixed(1));
        d.dot.setAttribute('cy', (cy + d.dy * (1 - d.p)).toFixed(1));
        d.dot.setAttribute('opacity', s.toFixed(2));
      });
    },
  };
}

/* --- REST Snapshot: resyncs now and then -------------------------------- */

function sync({ host, box, m }: Ctx): Widget {
  const label = el(host, 'text', { x: box.x, y: box.y + 9 }, styles.text);
  label.textContent = 'IN SYNC';
  const seq = el(host, 'text', { x: box.x + box.w, y: box.y + 9, 'text-anchor': 'end' }, styles.textDim);
  const ty = box.y + box.h - 3;
  el(host, 'line', { x1: box.x, y1: ty, x2: box.x + box.w, y2: ty }, styles.track);
  const bar = el(host, 'line', { x1: box.x, y1: ty, x2: box.x + box.w, y2: ty }, styles.fillLine);
  let wait = 3 + Math.random() * 4;
  let sweep = -1;
  return {
    frame(dt) {
      seq.textContent = `seq ${m.seq}`;
      if (sweep < 0) {
        wait -= dt;
        if (wait <= 0) {
          sweep = 0;
          label.textContent = 'RESYNC';
        }
        bar.setAttribute('opacity', '0');
        return;
      }
      sweep += dt / 1.1;
      const p = Math.min(1, sweep);
      bar.setAttribute('x2', (box.x + p * box.w).toFixed(1));
      bar.setAttribute('opacity', String(sweep < 1 ? 1 : Math.max(0, 2 - sweep * 1.4)));
      if (sweep >= 1.45) {
        sweep = -1;
        wait = 7 + Math.random() * 6;
        label.textContent = 'IN SYNC';
      }
    },
  };
}

/* --- Feed Handler: a parse buffer filling, applied to the book in one go -- */

function bytes({ host, box }: Ctx): Widget {
  const n = 16;
  const gap = 2;
  const cw = (box.w - gap * (n - 1)) / n;
  const ch = 8;
  const y = box.y + (box.h - ch) / 2;
  const cells = Array.from({ length: n }, (_, i) => ({
    rect: el(host, 'rect', { x: box.x + i * (cw + gap), y, width: cw, height: ch, rx: 1 }, styles.cell),
    level: 0.12,
    target: 0.12,
  }));
  let filled = 0;
  return {
    frame(dt) {
      cells.forEach((c) => {
        c.level += (c.target - c.level) * (1 - Math.exp(-dt * 14));
        c.rect.setAttribute('opacity', c.level.toFixed(2));
      });
    },
    onIn(from) {
      const add = from === 'snap' ? 6 : 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < add && filled < n; k++) cells[filled++].target = 0.9;
    },
    onOut() {
      cells.forEach((c) => {
        c.target = 0.12;
      });
      filled = 0;
    },
  };
}

/* --- L2 Order Book: depth either side of the mid, sizes churning ---------- */

function ladder({ host, box, m }: Ctx): Widget {
  const levels = m.bids.length;
  const mid = box.x + box.w / 2;
  const gap = 3;
  const bw = (box.w / 2 - 6 - gap * (levels - 1)) / levels;
  const base = box.y + box.h;
  el(host, 'line', { x1: mid, y1: box.y, x2: mid, y2: base }, styles.track);
  const make = (side: 'bid' | 'ask', i: number) => {
    const x = side === 'bid' ? mid - 6 - (i + 1) * bw - i * gap : mid + 6 + i * (bw + gap);
    return {
      rect: el(host, 'rect', { x, y: base, width: bw, height: 0 }, side === 'bid' ? styles.bid : styles.ask),
      h: 0,
      flash: 0,
    };
  };
  const bids = Array.from({ length: levels }, (_, i) => make('bid', i));
  const asks = Array.from({ length: levels }, (_, i) => make('ask', i));
  return {
    frame(dt) {
      const draw = (bars: typeof bids, sizes: number[]) =>
        bars.forEach((bar, i) => {
          const target = (sizes[i] / 9) * box.h;
          bar.h += (target - bar.h) * (1 - Math.exp(-dt * 8));
          bar.flash = decay(bar.flash, dt, 3);
          bar.rect.setAttribute('y', (base - bar.h).toFixed(1));
          bar.rect.setAttribute('height', bar.h.toFixed(1));
          bar.rect.setAttribute('opacity', (0.55 + 0.45 * bar.flash).toFixed(2));
        });
      draw(bids, m.bids);
      draw(asks, m.asks);
    },
    onIn() {
      const { side, level } = applyUpdate(m);
      (side === 'bid' ? bids : asks)[level].flash = 1;
    },
  };
}

/* --- Signal Engine: microprice walking ------------------------------------ */

function spark({ host, box, m }: Ctx): Widget {
  const tw = 52;
  const w = box.w - tw - 8;
  const line = el(host, 'polyline', { points: '' }, styles.line);
  const head = el(host, 'circle', { r: 2 }, styles.head);
  const value = el(host, 'text', { x: box.x + box.w, y: box.y + box.h / 2 + 3.5, 'text-anchor': 'end' }, styles.value);
  const draw = () => {
    const pts = series(m.microHist, box.x, box.y + 2, w, box.h - 4);
    line.setAttribute('points', pts);
    const last = pts.split(' ').pop()?.split(',');
    if (last) {
      head.setAttribute('cx', last[0]);
      head.setAttribute('cy', last[1]);
    }
    value.textContent = price(m.micro, 3);
  };
  draw();
  return {
    frame() {},
    onIn() {
      sampleMicro(m);
      draw();
    },
  };
}

/* --- Spread Model: the spread breathing around the mid ------------------- */

function band({ host, box, m }: Ctx): Widget {
  const tw = 46;
  const w = box.w - tw - 8;
  const cy = box.y + box.h / 2;
  el(host, 'line', { x1: box.x, y1: cy, x2: box.x + w, y2: cy }, styles.midLine);
  const upper = el(host, 'polyline', { points: '' }, styles.line);
  const lower = el(host, 'polyline', { points: '' }, styles.line);
  const value = el(host, 'text', { x: box.x + box.w, y: cy + 3.5, 'text-anchor': 'end' }, styles.value);
  const draw = () => {
    // The two edges of the spread, mirrored about the mid.
    const amp = (box.h / 2 - 1) / 0.034;
    const n = m.halfHist.length;
    const edge = (sign: number) =>
      m.halfHist
        .map((v, i) => `${(box.x + (i / Math.max(1, n - 1)) * w).toFixed(1)},${(cy + sign * v * amp).toFixed(1)}`)
        .join(' ');
    upper.setAttribute('points', edge(-1));
    lower.setAttribute('points', edge(1));
    value.textContent = `±${price(m.half, 3)}`;
  };
  draw();
  return {
    frame() {},
    onIn() {
      sampleHalf(m);
      draw();
    },
  };
}

/* --- Inventory Risk: position between two hard limits --------------------- */

function gauge({ host, box, m }: Ctx): Widget {
  const tw = 30;
  const w = box.w - tw - 10;
  const cy = box.y + box.h / 2;
  el(host, 'line', { x1: box.x, y1: cy, x2: box.x + w, y2: cy }, styles.track);
  [0, 0.5, 1].forEach((f) =>
    el(host, 'line', { x1: box.x + f * w, y1: cy - (f === 0.5 ? 3 : 6), x2: box.x + f * w, y2: cy + (f === 0.5 ? 3 : 6) }, f === 0.5 ? styles.track : styles.limit),
  );
  const needle = el(host, 'rect', { x: 0, y: cy - 6, width: 3, height: 12, rx: 1 }, styles.needle);
  const value = el(host, 'text', { x: box.x + box.w, y: cy + 3.5, 'text-anchor': 'end' }, styles.value);
  let shown = 0;
  let target = 0;
  return {
    frame(dt) {
      shown += (target - shown) * (1 - Math.exp(-dt * 4));
      const f = 0.5 + (shown / m.limit) * 0.5;
      needle.setAttribute('x', (box.x + f * w - 1.5).toFixed(1));
      value.textContent = signed(Math.round(shown));
    },
    onIn() {
      target = m.position;
    },
  };
}

/* --- Quote Engine: a two-sided quote, re-pricing --------------------------- */

function quote({ host, box, m }: Ctx): Widget {
  const cy = box.y + box.h / 2 + 4;
  const bid = el(host, 'text', { x: box.x, y: cy }, styles.bidText);
  const slash = el(host, 'text', { x: box.x + 52, y: cy }, styles.textDim);
  slash.textContent = '/';
  const ask = el(host, 'text', { x: box.x + 62, y: cy }, styles.askText);
  const tag = el(host, 'text', { x: box.x + box.w, y: cy - 1, 'text-anchor': 'end' }, styles.textDim);
  tag.textContent = 'BID / ASK';
  let flash = 0;
  const draw = () => {
    bid.textContent = price(m.bidPx);
    ask.textContent = price(m.askPx);
  };
  draw();
  return {
    frame(dt) {
      flash = decay(flash, dt, 3.5);
      const o = (0.7 + 0.3 * flash).toFixed(2);
      bid.setAttribute('opacity', o);
      ask.setAttribute('opacity', o);
    },
    onIn() {
      if (requote(m)) flash = 1;
      draw();
    },
  };
}

/* --- Order Gateway: orders out, acks back ---------------------------------- */

function acks({ host, box }: Ctx): Widget {
  const outY = box.y + box.h * 0.3;
  const backY = box.y + box.h * 0.75;
  el(host, 'line', { x1: box.x, y1: outY, x2: box.x + box.w, y2: outY }, styles.track);
  el(host, 'line', { x1: box.x, y1: backY, x2: box.x + box.w, y2: backY }, styles.track);
  const outs = Array.from({ length: 6 }, () => ({ el: el(host, 'rect', { width: 7, height: 3, y: outY - 1.5, opacity: 0 }, styles.order), p: -1 }));
  const backs = Array.from({ length: 6 }, () => ({ el: el(host, 'circle', { r: 1.8, cy: backY, opacity: 0 }, styles.ack), p: -1, wait: 0 }));
  return {
    frame(dt) {
      outs.forEach((o) => {
        if (o.p < 0) return;
        o.p += dt / 0.9;
        if (o.p >= 1) {
          o.p = -1;
          o.el.setAttribute('opacity', '0');
          const b = backs.find((k) => k.p < 0 && k.wait <= 0);
          if (b) b.wait = 0.25 + Math.random() * 0.35;
          return;
        }
        o.el.setAttribute('x', (box.x + o.p * (box.w - 7)).toFixed(1));
        o.el.setAttribute('opacity', Math.min(1, o.p / 0.1, (1 - o.p) / 0.1).toFixed(2));
      });
      backs.forEach((b) => {
        if (b.wait > 0) {
          b.wait -= dt;
          if (b.wait <= 0) b.p = 0;
          return;
        }
        if (b.p < 0) return;
        b.p += dt / 0.9;
        if (b.p >= 1) {
          b.p = -1;
          b.el.setAttribute('opacity', '0');
          return;
        }
        b.el.setAttribute('cx', (box.x + box.w - b.p * box.w).toFixed(1));
        b.el.setAttribute('opacity', Math.min(1, b.p / 0.1, (1 - b.p) / 0.1).toFixed(2));
      });
    },
    onIn() {
      const o = outs.find((k) => k.p < 0);
      if (o) o.p = 0;
    },
  };
}

/* --- Position Store: position and a running count of fills --------------- */

function counter({ host, box, m }: Ctx): Widget {
  const cy = box.y + box.h / 2 + 4;
  const posLabel = el(host, 'text', { x: box.x, y: cy }, styles.textDim);
  posLabel.textContent = 'POS';
  const pos = el(host, 'text', { x: box.x + 28, y: cy }, styles.value);
  const fillsLabel = el(host, 'text', { x: box.x + box.w - 44, y: cy, 'text-anchor': 'end' }, styles.textDim);
  fillsLabel.textContent = 'FILLS';
  const fills = el(host, 'text', { x: box.x + box.w, y: cy, 'text-anchor': 'end' }, styles.value);
  let flash = 0;
  const draw = () => {
    pos.textContent = signed(m.position);
    fills.textContent = String(m.fills);
  };
  draw();
  return {
    frame(dt) {
      flash = decay(flash, dt, 3.5);
      pos.setAttribute('opacity', (0.7 + 0.3 * flash).toFixed(2));
    },
    onIn() {
      fill(m);
      flash = 1;
      draw();
    },
  };
}

const MAKERS: Record<LiveKind, (ctx: Ctx) => Widget> = {
  ...AI_WIDGETS,
  ...ROOM_WIDGETS,
  ticks,
  sync,
  bytes,
  ladder,
  spark,
  band,
  gauge,
  quote,
  acks,
  counter,
};

export function makeWidget(kind: LiveKind, ctx: Ctx): Widget {
  return MAKERS[kind](ctx);
}
