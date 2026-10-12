'use client';

import { useRef } from 'react';
import { gsap, useGSAP } from '@/lib/gsap';
import { identity } from '@/config/content';
import { heroState } from '@/lib/heroState';
import { scrollState } from '@/lib/scrollState';
import styles from './NowLine.module.css';

/* ============================================================================
   NOW LINE — "these days", in the hero

   One line at a time (owner's call: a list of everything read as a list,
   not a moment), in step with the field, where the sphere has become the
   matching sculpture (gpgpu/heroGlyphs.ts). The line walks on by itself;
   the short hairline of the item on show fills as its turn runs. Hovering
   the line, a tick or the sculpture holds it; a tick (hover, focus or
   click) shows its item.

   Per-frame state stays outside React: the ticker reads heroState and only
   touches the DOM when the item on show changes.
   ========================================================================= */

/** Seconds each item is on show before the next. */
const TURN = 5.6;

function words(slot: HTMLElement, text: string) {
  slot.replaceChildren(
    ...text.split(' ').map((w, i, all) => {
      const span = document.createElement('span');
      span.className = styles.word;
      span.textContent = i < all.length - 1 ? `${w} ` : w;
      return span;
    }),
  );
}

export function NowLine({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { heading, items } = identity.now;

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const slots = [...root.querySelectorAll<HTMLElement>(`.${styles.slot}`)];
      const ticks = [...root.querySelectorAll<HTMLButtonElement>('[data-tick]')];
      const fills = ticks.map((t) => t.querySelector<HTMLElement>(`.${styles.fill}`));
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let front = 0;
      let shown = heroState.active;
      let timer = 0;

      words(slots[0], items[shown].label);
      gsap.set(slots[1], { opacity: 0 });

      const show = (i: number) => {
        const out = slots[front];
        front = 1 - front;
        const next = slots[front];
        words(next, items[i].label);
        out.setAttribute('aria-hidden', 'true');
        next.removeAttribute('aria-hidden');
        gsap.killTweensOf([out.children, next.children]);
        gsap.set(next, { opacity: 1 });
        if (reduced) {
          gsap.fromTo(out, { opacity: 1 }, { opacity: 0, duration: 0.5, ease: 'power1.out' });
          gsap.fromTo(next, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power1.out' });
        } else {
          // Out through the top of the mask, in from below, word by word:
          // timed with the field, where the sculpture is becoming the next.
          gsap.fromTo(
            out.children,
            { yPercent: 0, y: 0, opacity: 1 },
            { yPercent: -110, y: 0, opacity: 0, duration: 0.55, stagger: 0.03, ease: 'power3.in' },
          );
          gsap.fromTo(
            next.children,
            { yPercent: 110, y: 0, opacity: 0 },
            { yPercent: 0, y: 0, opacity: 1, duration: 1.0, stagger: 0.045, delay: 0.35, ease: 'expo.out' },
          );
        }
        ticks.forEach((t, k) => {
          t.dataset.on = k === i ? 'true' : 'false';
          t.setAttribute('aria-pressed', k === i ? 'true' : 'false');
        });
        fills.forEach((f, k) => k !== i && f && gsap.set(f, { scaleX: 0 }));
        shown = i;
        timer = 0;
      };

      const tick = (_t: number, deltaMs: number) => {
        const dt = Math.min(deltaMs / 1000, 0.1);
        const held = heroState.lineHover || heroState.glyphHover;
        if (held) timer = 0;
        else if (scrollState.chapterT < 0.5 && heroState.intro > 0.5 && !document.hidden) {
          timer += dt;
          if (timer >= TURN) heroState.active = (heroState.active + 1) % items.length;
        }
        if (heroState.active !== shown) show(heroState.active);
        const f = fills[shown];
        if (f) gsap.set(f, { scaleX: held ? 1 : timer / TURN });
      };

      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        heroState.lineHover = false;
      };
    },
    { scope: ref },
  );

  const hold = () => {
    heroState.lineHover = true;
  };
  const release = () => {
    heroState.lineHover = false;
  };
  const pick = (i: number) => () => {
    heroState.active = i;
    heroState.lineHover = true;
  };

  return (
    <div ref={ref} className={`${styles.root} ${className ?? ''}`}>
      <p className={styles.heading}>{heading}</p>
      <p className={styles.line} onPointerEnter={hold} onPointerLeave={release}>
        <span className={styles.slot}>{items[0].label}</span>
        <span className={styles.slot} aria-hidden="true" />
      </p>
      <div className={styles.ticks} role="group" aria-label={heading}>
        {items.map((item, i) => (
          <button
            key={item.glyph}
            type="button"
            data-tick=""
            data-on={i === 0 ? 'true' : 'false'}
            aria-pressed={i === 0}
            aria-label={item.label}
            className={styles.tick}
            onPointerEnter={pick(i)}
            onPointerLeave={release}
            onFocus={pick(i)}
            onBlur={release}
            onClick={pick(i)}
          >
            <span className={styles.track}>
              <span className={styles.fill} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
