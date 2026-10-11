/* ============================================================================
   ROOM — the toy room behind Realtime Scribl's readouts.

   One stroke is being drawn at a time; the canvas and the local echo both
   read it, so the echo visibly draws in step with the pointer. Players join
   and leave now and then. Illustrative only (the dossier says so).
   ========================================================================= */

export type Room = {
  /** The stroke being drawn: points in 0..1 strip space. */
  stroke: { x: number; y: number }[];
  /** How much of it is drawn, 0..1. */
  drawn: number;
  /** Fades the finished stroke out before the next. */
  fade: number;
  players: number;
  strokes: number;
};

export function newStroke(room: Room) {
  const n = 28;
  const phase = Math.random() * Math.PI * 2;
  const freq = 1.5 + Math.random() * 2;
  const tilt = (Math.random() - 0.5) * 0.4;
  room.stroke = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return {
      x: t,
      y: 0.5 + tilt * (t - 0.5) + 0.32 * Math.sin(phase + t * freq * Math.PI) * Math.sin(t * Math.PI),
    };
  });
  room.drawn = 0;
  room.fade = 1;
}

export function createRoom(): Room {
  const room: Room = { stroke: [], drawn: 0, fade: 1, players: 4, strokes: 311 };
  newStroke(room);
  return room;
}

/** Advances the drawing: draw over ~2.2 s, hold, fade, start the next. */
export function stepRoom(room: Room, dt: number) {
  if (room.drawn < 1) {
    room.drawn = Math.min(1, room.drawn + dt / 2.2);
    return;
  }
  room.fade -= dt / 0.9;
  if (room.fade <= 0) newStroke(room);
}

export function rejoin(room: Room) {
  const join = room.players < 3 || (room.players < 8 && Math.random() < 0.6);
  room.players += join ? 1 : -1;
  return join;
}
