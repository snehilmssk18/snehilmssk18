import { decay, el, type Ctx, type Widget } from './draw';
import { rejoin, stepRoom } from './room';
import styles from './Live.module.css';

/* ============================================================================
   READOUTS — Realtime Scribl. Same contract as widgets.ts.
   ========================================================================= */

/** The room's current stroke as polyline points inside a strip, up to `drawn`. */
function strokePoints(ctx: Ctx) {
  const { box, room } = ctx;
  const n = Math.max(2, Math.ceil(room.drawn * room.stroke.length));
  return room.stroke
    .slice(0, n)
    .map((p) => `${(box.x + p.x * box.w).toFixed(1)},${(box.y + p.y * box.h).toFixed(1)}`)
    .join(' ');
}

/* --- React Canvas: the host drawing ---------------------------------------- */

function stroke(ctx: Ctx): Widget {
  const { host, room } = ctx;
  const line = el(host, 'polyline', { points: '' }, styles.ink);
  return {
    frame(dt) {
      // The canvas owns the room's clock: one stroke at a time.
      stepRoom(room, dt);
      line.setAttribute('points', strokePoints(ctx));
      line.setAttribute('opacity', room.fade.toFixed(2));
    },
  };
}

/* --- Local Echo: the same stroke, drawn before any ack -------------------- */

function echo(ctx: Ctx): Widget {
  const { host, box, room } = ctx;
  const line = el(host, 'polyline', { points: '' }, styles.echo);
  const tag = el(host, 'text', { x: box.x + box.w, y: box.y + 7, 'text-anchor': 'end' }, styles.text);
  tag.textContent = 'LOCAL';
  return {
    frame() {
      line.setAttribute('points', strokePoints(ctx));
      line.setAttribute('opacity', room.fade.toFixed(2));
    },
  };
}

/* --- Room Join: seats filling and emptying ------------------------------- */

function seats({ host, box, room }: Ctx): Widget {
  const n = 8;
  const cy = box.y + box.h / 2;
  const step = Math.min(18, box.w / n);
  const dots = Array.from({ length: n }, (_, i) => ({
    c: el(host, 'circle', { cx: box.x + 4 + i * step, cy, r: 3.5 }, styles.seat),
    pop: 0,
  }));
  const count = el(host, 'text', { x: box.x + box.w, y: cy + 3.5, 'text-anchor': 'end' }, styles.value);
  let wait = 3 + Math.random() * 3;
  return {
    frame(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = 5 + Math.random() * 4;
        if (rejoin(room)) dots[room.players - 1].pop = 1;
      }
      dots.forEach((d, i) => {
        d.pop = decay(d.pop, dt, 3);
        d.c.setAttribute('data-taken', i < room.players ? 'true' : 'false');
        d.c.setAttribute('r', (3.5 + d.pop * 2).toFixed(2));
      });
      count.textContent = `${room.players}/8`;
    },
  };
}

/* --- Room Manager: who holds the pen ------------------------------------- */

function roster({ host, box, room }: Ctx): Widget {
  const cy = box.y + box.h / 2;
  el(host, 'circle', { cx: box.x + 4, cy, r: 4 }, styles.head);
  el(host, 'circle', { cx: box.x + 4, cy, r: 7 }, styles.ring);
  el(host, 'text', { x: box.x + 16, y: cy + 3.5 }, styles.text).textContent = 'HOST';
  const players = el(host, 'text', { x: box.x + box.w, y: cy + 3.5, 'text-anchor': 'end' }, styles.value);
  return {
    frame() {
      players.textContent = `${room.players} PLAYERS`;
    },
  };
}

/* --- Stroke State: an append-only log, scrolling as it grows -------------- */

function log({ host, box, room }: Ctx): Widget {
  const tw = 40;
  const w = box.w - tw - 8;
  const cw = 7;
  const gap = 3;
  const fit = Math.floor((w + gap) / (cw + gap));
  const y = box.y + (box.h - 8) / 2;
  type Cell = { rect: SVGRectElement; slot: number; x: number; fresh: number };
  let cells: Cell[] = [];
  const count = el(host, 'text', { x: box.x + box.w, y: box.y + box.h / 2 + 3.5, 'text-anchor': 'end' }, styles.value);
  const xOf = (slot: number) => box.x + slot * (cw + gap);
  const append = (fresh: number) => {
    const slot = cells.length;
    cells.push({ rect: el(host, 'rect', { y, width: cw, height: 8, rx: 1 }, styles.cell), slot, x: xOf(slot), fresh });
    if (cells.length > fit) {
      cells[0].rect.remove();
      cells = cells.slice(1);
      cells.forEach((c, i) => {
        c.slot = i;
      });
    }
  };
  for (let i = 0; i < fit - 3; i++) append(0);
  return {
    frame(dt) {
      const k = 1 - Math.exp(-dt * 8);
      cells.forEach((c) => {
        c.x += (xOf(c.slot) - c.x) * k;
        c.fresh = decay(c.fresh, dt, 2);
        c.rect.setAttribute('x', c.x.toFixed(1));
        c.rect.setAttribute('opacity', (0.35 + 0.6 * c.fresh).toFixed(2));
      });
      count.textContent = `#${room.strokes}`;
    },
    onIn() {
      room.strokes++;
      append(1);
    },
  };
}

/* --- Tick Scheduler: a fixed-rate playhead ---------------------------------- */

const TICK_PERIOD = 1.2;

function metronome({ host, box }: Ctx): Widget {
  const n = 12;
  const cy = box.y + box.h / 2;
  const marks = Array.from({ length: n }, (_, i) => ({
    l: el(host, 'line', { x1: box.x + (i + 0.5) * (box.w / n), y1: cy - 5, x2: box.x + (i + 0.5) * (box.w / n), y2: cy + 5 }, styles.limit),
    lit: 0,
  }));
  const head = el(host, 'rect', { y: box.y, width: 2, height: box.h, rx: 1 }, styles.needle);
  let t = 0;
  let last = -1;
  return {
    frame(dt) {
      t = (t + dt / TICK_PERIOD) % 1;
      const i = Math.floor(t * n);
      if (i !== last) {
        marks[i].lit = 1;
        last = i;
      }
      head.setAttribute('x', (box.x + t * box.w - 1).toFixed(1));
      marks.forEach((m) => {
        m.lit = decay(m.lit, dt, 2.5);
        m.l.setAttribute('opacity', (0.25 + 0.75 * m.lit).toFixed(2));
      });
    },
  };
}

/* --- Broadcast Fanout: one batch, out to every player ------------------- */

function fan({ host, box }: Ctx): Widget {
  const n = 5;
  const sx = box.x + 4;
  const sy = box.y + box.h / 2;
  const ends = Array.from({ length: n }, (_, i) => ({ x: box.x + box.w - 4, y: box.y + 2 + (i / (n - 1)) * (box.h - 4) }));
  ends.forEach((e) => el(host, 'line', { x1: sx, y1: sy, x2: e.x, y2: e.y }, styles.track));
  ends.forEach((e) => el(host, 'circle', { cx: e.x, cy: e.y, r: 2 }, styles.seat));
  el(host, 'circle', { cx: sx, cy: sy, r: 2.5 }, styles.head);
  const dots = ends.map(() => el(host, 'circle', { r: 2.2, opacity: 0 }, styles.ack));
  let p = -1;
  return {
    frame(dt) {
      if (p < 0) return;
      p += dt / 0.8;
      if (p >= 1) {
        p = -1;
        dots.forEach((d) => d.setAttribute('opacity', '0'));
        return;
      }
      const o = Math.min(1, p / 0.1, (1 - p) / 0.15).toFixed(2);
      dots.forEach((d, i) => {
        d.setAttribute('cx', (sx + (ends[i].x - sx) * p).toFixed(1));
        d.setAttribute('cy', (sy + (ends[i].y - sy) * p).toFixed(1));
        d.setAttribute('opacity', o);
      });
    },
    onIn() {
      p = 0;
    },
  };
}

export const ROOM_WIDGETS = { stroke, echo, seats, roster, log, metronome, fan };
