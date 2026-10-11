/* ============================================================================
   EXPERIENCE STATE — a mutable singleton, like scrollState.

   The Experience chapter holds the viewport while its stations pass, and the
   bead field walks a chain of formations in step with it. Thaw's
   ScrollTrigger writes `progress`; ParticleField reads it every frame and
   writes back where each glyph label should sit on screen; Thaw's ticker
   moves the labels there. React never re-renders for any of it.
   ========================================================================= */

export type MarkPosition = { x: number; y: number; o: number };

export const experienceState = {
  /** 0 → 1 through the held chapter. Stays 0 when it is not held (phones,
      reduced motion): the chapter then shows the stream alone. */
  progress: 0,
  /** Damped progress: what the field consumes. */
  smooth: 0,
  /** Screen position and opacity of each glyph label, by anchor name. */
  marks: {} as Record<string, MarkPosition>,
};

/* Station centres along the held chapter, and the chain the field walks:
   pipeline → book → vault → stream. The chapter opens ON the first station
   (owner's call: no opening screen of just the stream): the intro sphere
   becomes the pipeline directly and Yield3 · Propellyr is there as the
   chapter arrives. Each glyph holds through a wide plateau around its
   station, then morphs straight into the next (a detour through the stream
   between stations read as filler). The closing stream is the one that
   flows on into the first project crystal's engine (ParticleField, the
   sink). The stations are also the only snap points. */
export const STATION_CENTRES = [0, 0.42, 0.84] as const;

const CHAIN_KEYS: [number, number][] = [
  [0, 1],
  [0.16, 1],
  [0.26, 2],
  [0.58, 2],
  [0.68, 3],
  [0.9, 3],
  [0.96, 4],
  [1, 4],
];

/** Progress → position on the chain, 0 → 4. */
export function chainCoord(p: number) {
  if (p <= 0) return CHAIN_KEYS[0][1];
  for (let i = 0; i < CHAIN_KEYS.length - 1; i++) {
    const [p0, c0] = CHAIN_KEYS[i];
    const [p1, c1] = CHAIN_KEYS[i + 1];
    if (p <= p1) return c0 + ((p - p0) / (p1 - p0 || 1)) * (c1 - c0);
  }
  return 4;
}
