import type { Box } from '../layout';
import type { Market } from './market';
import type { Ai } from './ai';
import type { Room } from './room';

/* ============================================================================
   DRAW — what every readout shares: the widget contract, the context it is
   built with (its strip, and the three toy worlds), and small SVG helpers.
   ========================================================================= */

export type Widget = {
  frame(dt: number, venueTicks: number): void;
  onIn?(from: string): void;
  onOut?(to: string): void;
};

export type Ctx = {
  host: SVGGElement;
  box: Box;
  /** The Market Making Engine's toy market. */
  m: Market;
  /** The AI Portfolio Manager's toy session. */
  ai: Ai;
  /** Realtime Scribl's toy room. */
  room: Room;
};

export const NS = 'http://www.w3.org/2000/svg';

export function el<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  tag: K,
  attrs: Record<string, string | number>,
  cls?: string,
) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  if (cls) node.setAttribute('class', cls);
  parent.append(node);
  return node;
}

export const decay = (v: number, dt: number, rate = 4) => v * Math.exp(-dt * rate);

/** Polyline points for a series, fitted into a box with a little padding. */
export function series(values: number[], x: number, y: number, w: number, h: number, lo?: number, hi?: number) {
  if (values.length < 2) return '';
  const min = lo ?? Math.min(...values);
  const max = hi ?? Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, i) => {
      const px = x + (i / (values.length - 1)) * w;
      const py = y + h - ((v - min) / span) * h;
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
}

