'use client';

import { Fragment, useRef } from 'react';
import { gsap, useGSAP } from '@/lib/gsap';
import styles from './GlitchText.module.css';

/* ============================================================================
   GLITCH TEXT

   A line that opens as the first of `lines` and corrupts into each of the
   next in turn, one word at a time (owner's call: the motto reads as a
   sentence in three beats, "Why be…", "when one can be", "Master of…").
   Words are aligned by position, so words two lines share hold still and
   only the ones that differ glitch: each scrambles through signal glyphs
   while two sliced, offset copies of the incoming word tear across it.
   Hovering replays the whole sequence.

   Layout never moves: invisible copies of every line, stacked in one cell,
   reserve the largest size, and the live words sit over them. The server
   renders the `rest` line (the last unless given), so reduced motion and
   no-JS visitors read that one; screen readers get the whole sentence.
   ========================================================================= */

const GLYPHS = '!<>-_\\/[]{}=+*^?#01';
const WORD_SECONDS = 0.55;
/** Seconds each line between the first and the last stays readable, at
    least; longer lines hold longer, so the main quote can be read. */
const HOLD = 1.5;
const HOLD_PER_WORD = 0.3;

type Props = {
  /** The beats, first to last (at least two). */
  lines: readonly string[];
  /** Seconds after mount before the first transition. */
  delay: number;
  /** The line shown where nothing plays (reduced motion, no JS). */
  rest?: number;
  className?: string;
};

export function GlitchText({ lines, delay, rest, className }: Props) {
  const root = useRef<HTMLParagraphElement>(null);
  const split = lines.map((l) => l.split(' '));
  const count = Math.max(...split.map((w) => w.length));
  const word = (line: number, i: number) => split[line][i] ?? '';
  const last = lines.length - 1;
  const still = rest ?? last;
  const hold = (n: number) => Math.max(HOLD, split[n].length * HOLD_PER_WORD);

  useGSAP(
    () => {
      const words = gsap.utils.toArray<HTMLElement>(`.${styles.word}`, root.current);
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        words.forEach((el, i) => (el.textContent = word(0, i)));

        /* One word after another, from line a to line b, skipping the words
           both share. */
        const step = (a: number, b: number, stagger: number) => {
          const tl = gsap.timeline();
          let k = 0;
          words.forEach((el, i) => {
            const target = word(b, i);
            const other = word(a, i);
            if (target === other) return;
            const at = k++ * stagger;
            tl.call(
              () => {
                el.dataset.text = target || other;
                el.classList.add(styles.glitching);
              },
              [],
              at,
            )
              .to(
                el,
                {
                  duration: WORD_SECONDS,
                  ease: 'none',
                  scrambleText: { text: target, chars: GLYPHS, speed: 0.9, revealDelay: 0.18 },
                },
                at,
              )
              .call(() => el.classList.remove(styles.glitching), [], at + WORD_SECONDS);
          });
          return tl;
        };

        /* Every beat in turn, holding each middle one long enough to read. */
        const sequence = (stagger: number) => {
          const tl = gsap.timeline();
          for (let n = 1; n <= last; n++) tl.add(step(n - 1, n, stagger), n === 1 ? 0 : `+=${hold(n - 1)}`);
          return tl;
        };

        let current = gsap.timeline({ delay }).add(sequence(0.12));

        const replay = () => {
          if (current.isActive()) return;
          current = gsap.timeline().add(step(last, 0, 0.05)).add(sequence(0.1), `+=${HOLD}`);
        };
        const el = root.current;
        el?.addEventListener('pointerenter', replay);

        return () => {
          el?.removeEventListener('pointerenter', replay);
          current.kill();
          words.forEach((w, i) => {
            w.textContent = word(still, i);
            w.classList.remove(styles.glitching);
          });
        };
      });

      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <p ref={root} className={`${styles.root} ${className ?? ''}`}>
      <span className="u-sr">{lines.join(' ')}</span>
      <span className={styles.ghost} aria-hidden="true">
        {lines.map((l, n) => (
          <span key={n}>{l}</span>
        ))}
      </span>
      <span className={styles.live} aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <Fragment key={i}>
            <span className={styles.word}>{word(still, i)}</span>{' '}
          </Fragment>
        ))}
      </span>
    </p>
  );
}
