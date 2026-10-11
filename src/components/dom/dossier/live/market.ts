/* ============================================================================
   MARKET — the toy market behind the Market Making Engine's readouts.

   One small shared state so every readout tells the same story: the venue
   ticks the mid, the book's sizes churn, the quote sits around the mid and
   leans against the position, fills move the position, and the position
   comes back to inventory risk as exposure. All of it is simulated and
   illustrative (the dossier says so); nothing here is a measured figure.

   Nodes change it when a packet bead arrives at them (useLive), so the
   numbers move in step with what the diagram shows flowing.
   ========================================================================= */

const HOME = 101.25;
const TICK = 0.01;
const LEVELS = 5;
/** Venue updates per second, on average. */
const VENUE_RATE = 5.5;
const HISTORY = 32;

export type Market = {
  mid: number;
  micro: number;
  half: number;
  position: number;
  limit: number;
  fills: number;
  seq: number;
  /** Sizes by level, best first. */
  bids: number[];
  asks: number[];
  bidPx: number;
  askPx: number;
  microHist: number[];
  halfHist: number[];
  pending: number;
};

const size = () => 1 + Math.floor(Math.random() * 9);
const round = (v: number) => Math.round(v / TICK) * TICK;

export function createMarket(): Market {
  const m: Market = {
    mid: HOME,
    micro: HOME,
    half: 0.02,
    position: 0,
    limit: 20,
    fills: 0,
    seq: 48210,
    bids: Array.from({ length: LEVELS }, size),
    asks: Array.from({ length: LEVELS }, size),
    bidPx: HOME - 0.02,
    askPx: HOME + 0.02,
    microHist: [],
    halfHist: [],
    pending: 0,
  };
  // Start with history already on screen, not an empty line drawing in.
  for (let i = 0; i < HISTORY; i++) {
    venueTick(m);
    applyUpdate(m);
    sampleMicro(m);
    sampleHalf(m);
  }
  requote(m);
  return m;
}

function venueTick(m: Market) {
  m.mid += (Math.random() - 0.5) * 0.006 + (HOME - m.mid) * 0.02;
  const book = Math.random() < 0.5 ? m.bids : m.asks;
  const i = Math.floor(Math.random() * LEVELS);
  book[i] = Math.max(1, Math.min(9, book[i] + (Math.random() < 0.5 ? -1 : 1)));
  m.seq++;
}

/** Advances the venue. Returns how many updates it sent this frame. */
export function stepMarket(m: Market, dt: number) {
  m.pending += dt * VENUE_RATE * (0.4 + Math.random() * 1.2);
  const n = Math.floor(m.pending);
  m.pending -= n;
  for (let i = 0; i < n; i++) venueTick(m);
  return n;
}

/** An update applied to the book. Returns which level changed. */
export function applyUpdate(m: Market) {
  const side = Math.random() < 0.5 ? 'bid' : 'ask';
  const level = Math.floor(Math.random() * LEVELS);
  (side === 'bid' ? m.bids : m.asks)[level] = size();
  const imbalance = (m.bids[0] - m.asks[0]) / (m.bids[0] + m.asks[0]);
  m.micro = m.mid + imbalance * 0.006;
  return { side, level } as const;
}

export function sampleMicro(m: Market) {
  m.microHist.push(m.micro);
  if (m.microHist.length > HISTORY) m.microHist.shift();
}

export function sampleHalf(m: Market) {
  m.half = Math.max(0.012, Math.min(0.034, m.half + (Math.random() - 0.5) * 0.005));
  m.halfHist.push(m.half);
  if (m.halfHist.length > HISTORY) m.halfHist.shift();
}

/** Re-prices the two-sided quote. Returns true if either side moved. */
export function requote(m: Market) {
  const skew = (-m.position / m.limit) * 0.01;
  const bid = round(m.micro - m.half + skew);
  const ask = round(m.micro + m.half + skew);
  const moved = bid !== m.bidPx || ask !== m.askPx;
  m.bidPx = bid;
  m.askPx = ask;
  return moved;
}

/** A fill. It leans against the position: the further out, the likelier a
    fill brings it back, the way the skew makes it in the real engine. */
export function fill(m: Market) {
  const back = 0.5 + 0.35 * (Math.abs(m.position) / m.limit);
  const toward = Math.random() < back ? -Math.sign(m.position || 1) : Math.sign(m.position || 1);
  const qty = 1 + Math.floor(Math.random() * 3);
  m.position = Math.max(-m.limit, Math.min(m.limit, m.position + toward * qty));
  m.fills++;
}

export const price = (v: number, digits = 2) => v.toFixed(digits);
export const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
