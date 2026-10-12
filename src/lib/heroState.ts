/* ============================================================================
   HERO STATE — "these days", outside React like scrollState.

   The hero sphere becomes one sculpture at a time (gpgpu/heroGlyphs.ts),
   glyph to glyph. The DOM line (NowLine) walks `active` on a timer; the
   field morphs to whatever it says. Hovering the line or the glyph holds
   the one on show.
   ========================================================================= */

export const heroState = {
  /** The item on show. Written by the line (timer, ticks); read by the field. */
  active: 0,
  /** The pointer or keyboard focus is on the line or its ticks. */
  lineHover: false,
  /** The cursor is on the hero glyph. Written by the field. */
  glyphHover: false,
  /** 0 → 1 once the preloader has gone: the sphere becomes the first glyph. */
  intro: 0,
};
