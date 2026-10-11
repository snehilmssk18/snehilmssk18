'use client';

import { forwardRef } from 'react';
import styles from './Transport.module.css';

/* ============================================================================
   TRANSPORT — the walkthrough's player.

   Play / pause, a scrubber with a tick at each step, the step counter, and a
   way out to explore. The scrubber is a real range input (keyboard and
   screen readers get it for free) drawn over a custom track; its position
   is written per frame by the dossier through the forwarded ref and the
   `--p` custom property, never through React state.

   In explore mode it shrinks to one button that replays the walkthrough.
   ========================================================================= */

type Props = {
  walking: boolean;
  playing: boolean;
  step: number;
  total: number;
  marks: number[];
  onToggle: () => void;
  onSeek: (p: number) => void;
  onExplore: () => void;
  onReplay: () => void;
};

const pad = (n: number) => String(n).padStart(2, '0');

export const Transport = forwardRef<HTMLInputElement, Props>(function Transport(
  { walking, playing, step, total, marks, onToggle, onSeek, onExplore, onReplay },
  scrubRef,
) {
  if (!walking) {
    return (
      <div className={styles.transport}>
        <button type="button" className={styles.replay} onClick={onReplay}>
          <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.icon}>
            <path d="M5 3.5 L12.5 8 L5 12.5 Z" />
          </svg>
          <span>Play walkthrough</span>
        </button>
      </div>
    );
  }

  return (
    <div className={styles.transport}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.play}
          onClick={onToggle}
          aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.icon}>
            {playing ? <path d="M5 3.5 V12.5 M11 3.5 V12.5" /> : <path d="M5 3.5 L12.5 8 L5 12.5 Z" />}
          </svg>
        </button>

        <div className={styles.scrub}>
          <div className={styles.track} aria-hidden="true">
            <div className={styles.fill} />
            {marks.map((m, i) => (
              <span
                key={m}
                className={styles.mark}
                data-done={i <= step ? '' : undefined}
                style={{ left: `${m * 100}%` }}
              />
            ))}
          </div>
          <input
            ref={scrubRef}
            className={styles.range}
            type="range"
            min={0}
            max={1000}
            step={1}
            defaultValue={0}
            aria-label="Walkthrough position"
            aria-valuetext={`Step ${step + 1} of ${total}`}
            onInput={(e) => onSeek(Number(e.currentTarget.value) / 1000)}
          />
        </div>

        <span className={`u-mono ${styles.count}`}>
          {pad(step + 1)} / {pad(total)}
        </span>
      </div>

      <button type="button" className={styles.explore} onClick={onExplore}>
        Skip to explore
      </button>
    </div>
  );
});
