import { decay, el, series, type Ctx, type Widget } from './draw';
import { nextPrompt, reestimate, repick, reprofile, reweight, tickPrice } from './ai';
import styles from './Live.module.css';

/* ============================================================================
   READOUTS — AI Portfolio Manager. Same contract as widgets.ts.
   ========================================================================= */

/* --- Streamlit UI: a request typed in, sent when it reaches the agent ----- */

function prompt({ host, box, ai }: Ctx): Widget {
  const cy = box.y + box.h / 2 + 4;
  const text = el(host, 'text', { x: box.x, y: cy }, styles.value);
  const caret = el(host, 'rect', { x: box.x, y: cy - 9, width: 1.5, height: 11 }, styles.needle);
  let typed = 0;
  let blink = 0;
  let chars = -1;
  return {
    frame(dt) {
      const full = ai.prompts[ai.prompt];
      typed = Math.min(full.length, typed + dt * 22);
      const n = Math.floor(typed);
      if (n !== chars) {
        // Measure only when the text changed: it forces a text layout.
        chars = n;
        text.textContent = full.slice(0, n);
        caret.setAttribute('x', (box.x + text.getComputedTextLength() + 2).toFixed(1));
      }
      blink += dt;
      caret.setAttribute('opacity', typed < full.length || Math.sin(blink * 6) > 0 ? '1' : '0');
    },
    onOut(to) {
      if (to !== 'agent') return;
      nextPrompt(ai);
      typed = 0;
    },
  };
}

/* --- Risk Profiler: appetite and horizon, re-read now and then ------------ */

function dial({ host, box, ai }: Ctx): Widget {
  const cy = box.y + box.h / 2 + 3.5;
  el(host, 'text', { x: box.x, y: cy }, styles.textDim).textContent = 'RISK';
  const segs = Array.from({ length: 5 }, (_, i) =>
    el(host, 'rect', { x: box.x + 34 + i * 15, y: cy - 8, width: 12, height: 6, rx: 1 }, styles.cell),
  );
  const horizon = el(host, 'text', { x: box.x + box.w, y: cy, 'text-anchor': 'end' }, styles.value);
  let wait = 6 + Math.random() * 4;
  const draw = () => {
    segs.forEach((s, i) => s.setAttribute('opacity', i < ai.risk ? '0.9' : '0.15'));
    horizon.textContent = `HORIZON ${ai.horizon}`;
  };
  draw();
  return {
    frame(dt) {
      wait -= dt;
      if (wait > 0) return;
      wait = 9 + Math.random() * 6;
      reprofile(ai);
      draw();
    },
  };
}

/* --- LangChain Agent: which way the last request was routed -------------- */

function route({ host, box }: Ctx): Widget {
  const cy = box.y + box.h / 2 + 3.5;
  el(host, 'text', { x: box.x, y: cy }, styles.textDim).textContent = 'ROUTE';
  const lanes = (['MODEL', 'TOOLS'] as const).map((name, i) => {
    const x = box.x + 52 + i * 78;
    const dot = el(host, 'circle', { cx: x, cy: cy - 3.5, r: 2.5 }, styles.head);
    const label = el(host, 'text', { x: x + 8, y: cy }, styles.textDim);
    label.textContent = name;
    return { dot, label, lit: 0 };
  });
  return {
    frame(dt) {
      lanes.forEach((l) => {
        l.lit = decay(l.lit, dt, 1.4);
        l.dot.setAttribute('opacity', (0.2 + 0.8 * l.lit).toFixed(2));
        l.label.setAttribute('opacity', (0.55 + 0.45 * l.lit).toFixed(2));
      });
    },
    onOut(to) {
      const lane = lanes[to === 'llm' ? 0 : to === 'tools' ? 1 : -1];
      if (lane) lane.lit = 1;
    },
  };
}

/* --- Session Memory: a context window of turns, oldest sliding out ------- */

function context({ host, box }: Ctx): Widget {
  const h = 8;
  const y = box.y + (box.h - h) / 2;
  const gap = 3;
  type Turn = { rect: SVGRectElement; w: number; x: number; target: number; o: number };
  let turns: Turn[] = [];
  const layoutTurns = () => {
    let x = box.x + box.w;
    for (let i = turns.length - 1; i >= 0; i--) {
      x -= turns[i].w;
      turns[i].target = x;
      x -= gap;
    }
  };
  const add = () => {
    const w = 10 + Math.random() * 26;
    turns.push({ rect: el(host, 'rect', { y, height: h, width: w, rx: 1.5 }, styles.cell), w, x: box.x + box.w, target: 0, o: 0 });
    layoutTurns();
  };
  for (let i = 0; i < 6; i++) add();
  turns.forEach((t) => {
    t.x = t.target;
    t.o = 0.7;
  });
  let wait = 2;
  return {
    frame(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = 2.2 + Math.random() * 1.6;
        add();
      }
      const k = 1 - Math.exp(-dt * 5);
      turns.forEach((t) => {
        t.x += (t.target - t.x) * k;
        const inside = t.x >= box.x - 0.5;
        t.o += ((inside ? 0.7 : 0) - t.o) * k;
        t.rect.setAttribute('x', t.x.toFixed(1));
        t.rect.setAttribute('opacity', t.o.toFixed(2));
      });
      turns = turns.filter((t) => {
        if (t.x < box.x - 1 && t.o < 0.02) {
          t.rect.remove();
          return false;
        }
        return true;
      });
    },
  };
}

/* --- GPT-3.5: tokens streaming out, cleared when they reach the report --- */

function tokens({ host, box }: Ctx): Widget {
  const rows = [box.y + 3, box.y + box.h - 9];
  const pool: { rect: SVGRectElement; w: number }[] = [];
  let x = box.x;
  let row = 0;
  let burst = 0;
  let acc = 0;
  const clear = () => {
    pool.forEach((t) => t.rect.remove());
    pool.length = 0;
    x = box.x;
    row = 0;
  };
  return {
    frame(dt) {
      if (burst <= 0) return;
      acc += dt * 14;
      while (acc >= 1 && burst > 0) {
        acc -= 1;
        burst--;
        const w = 5 + Math.random() * 18;
        if (x + w > box.x + box.w) {
          row++;
          x = box.x;
          if (row >= rows.length) clear();
        }
        pool.push({ rect: el(host, 'rect', { x, y: rows[row], width: w, height: 6, rx: 1.5 }, styles.cell), w });
        x += w + 3;
      }
    },
    onIn(from) {
      if (from === 'agent') burst += 8 + Math.floor(Math.random() * 8);
    },
    onOut(to) {
      if (to === 'report') clear();
    },
  };
}

/* --- Tool Registry: which tool was just called ---------------------------- */

function registry({ host, box }: Ctx): Widget {
  const names = [
    ['md', 'DATA'],
    ['capm', 'CAPM'],
    ['ef', 'FRONTIER'],
  ] as const;
  const cw = (box.w - 2 * 6) / 3;
  const chips = names.map(([id, name], i) => {
    const x = box.x + i * (cw + 6);
    const rect = el(host, 'rect', { x, y: box.y + 2, width: cw, height: box.h - 4, rx: 4 }, styles.chip);
    const label = el(host, 'text', { x: x + cw / 2, y: box.y + box.h / 2 + 3.5, 'text-anchor': 'middle' }, styles.textDim);
    label.textContent = name;
    return { id, rect, lit: 0 };
  });
  return {
    frame(dt) {
      chips.forEach((c) => {
        c.lit = decay(c.lit, dt, 1.6);
        c.rect.setAttribute('opacity', (0.25 + 0.75 * c.lit).toFixed(2));
      });
    },
    onOut(to) {
      const chip = chips.find((c) => c.id === to);
      if (chip) chip.lit = 1;
    },
  };
}

/* --- Allocation Report: weights settling; the rationale arrives ---------- */

function bars({ host, box, ai }: Ctx): Widget {
  const n = ai.weights.length;
  const tw = 64;
  const w = box.w - tw - 8;
  const gap = 4;
  const bw = (w - gap * (n - 1)) / n;
  const base = box.y + box.h;
  const cols = Array.from({ length: n }, (_, i) => ({
    rect: el(host, 'rect', { x: box.x + i * (bw + gap), y: base, width: bw, height: 0, rx: 1 }, i % 2 ? styles.ask : styles.bid),
    h: 0,
  }));
  const note = el(host, 'text', { x: box.x + box.w, y: box.y + box.h / 2 + 3.5, 'text-anchor': 'end' }, styles.text);
  note.textContent = 'RATIONALE';
  let lit = 0;
  return {
    frame(dt) {
      const max = Math.max(...ai.weights);
      cols.forEach((c, i) => {
        const target = (ai.weights[i] / max) * box.h;
        c.h += (target - c.h) * (1 - Math.exp(-dt * 5));
        c.rect.setAttribute('y', (base - c.h).toFixed(1));
        c.rect.setAttribute('height', c.h.toFixed(1));
      });
      lit = decay(lit, dt, 0.8);
      note.setAttribute('opacity', (0.15 + 0.85 * lit).toFixed(2));
    },
    onIn(from) {
      if (from === 'llm') lit = 1;
      else reweight(ai);
    },
  };
}

/* --- Market Data: a price walking --------------------------------------- */

function prices({ host, box, ai }: Ctx): Widget {
  const line = el(host, 'polyline', { points: '' }, styles.line);
  const head = el(host, 'circle', { r: 2 }, styles.head);
  let acc = 0;
  const draw = () => {
    const pts = series(ai.prices, box.x, box.y + 2, box.w, box.h - 4);
    line.setAttribute('points', pts);
    const last = pts.split(' ').pop()?.split(',');
    if (last) {
      head.setAttribute('cx', last[0]);
      head.setAttribute('cy', last[1]);
    }
  };
  draw();
  return {
    frame(dt) {
      acc += dt;
      if (acc < 0.45) return;
      acc = 0;
      tickPrice(ai);
      draw();
    },
  };
}

/* --- CAPM Allocator: assets by beta and expected return ------------------- */

function beta({ host, box, ai }: Ctx): Widget {
  const x0 = box.x;
  const y0 = box.y + box.h;
  el(host, 'line', { x1: x0, y1: y0, x2: x0 + box.w, y2: y0 }, styles.track);
  el(host, 'line', { x1: x0, y1: y0 - 2, x2: x0 + box.w, y2: box.y + 1 }, styles.midLine);
  const toX = (b: number) => x0 + ((b - 0.3) / 1.6) * box.w;
  const toY = (r: number) => y0 - ((r - 0.0) / 0.13) * box.h;
  const dots = ai.betas.map((p) => ({
    c: el(host, 'circle', { r: 2.2, cx: toX(p.b), cy: toY(p.r) }, styles.dot),
    x: toX(p.b),
    y: toY(p.r),
  }));
  return {
    frame(dt) {
      const k = 1 - Math.exp(-dt * 4);
      dots.forEach((d, i) => {
        const p = ai.betas[i];
        d.x += (toX(p.b) - d.x) * k;
        d.y += (Math.max(box.y + 2, Math.min(y0 - 2, toY(p.r))) - d.y) * k;
        d.c.setAttribute('cx', d.x.toFixed(1));
        d.c.setAttribute('cy', d.y.toFixed(1));
      });
    },
    onIn() {
      reestimate(ai);
    },
  };
}

/* --- Efficient Frontier: the chosen point sliding along the curve -------- */

function curve({ host, box, ai }: Ctx): Widget {
  const pts = Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    // Risk on x, return on y: a concave frontier rising out of the minimum.
    return { x: box.x + 6 + t * (box.w - 12), y: box.y + box.h - 2 - Math.sqrt(t) * (box.h - 4) };
  });
  el(host, 'polyline', { points: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') }, styles.line);
  const dot = el(host, 'circle', { r: 3 }, styles.needle);
  let shown = ai.pick;
  return {
    frame(dt) {
      shown += (ai.pick - shown) * (1 - Math.exp(-dt * 3));
      const f = shown * (pts.length - 1);
      const i = Math.min(pts.length - 2, Math.floor(f));
      const k = f - i;
      dot.setAttribute('cx', (pts[i].x + (pts[i + 1].x - pts[i].x) * k).toFixed(1));
      dot.setAttribute('cy', (pts[i].y + (pts[i + 1].y - pts[i].y) * k).toFixed(1));
    },
    onIn() {
      repick(ai);
    },
  };
}

export const AI_WIDGETS = { prompt, dial, route, context, tokens, registry, bars, prices, beta, curve };
