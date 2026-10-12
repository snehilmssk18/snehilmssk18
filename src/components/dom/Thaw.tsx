'use client';

import { useId, useRef, type CSSProperties } from 'react';
import { gsap, useGSAP, ScrollTrigger } from '@/lib/gsap';
import { Chapter } from './Chapter';
import { scrollTo, settleTo, smoothScrollActive, smoothScrollState } from './SmoothScroll';
import { chapters, experience, type ExperienceGlyph, type ExperienceStation } from '@/config/content';
import { experienceState, STATION_CENTRES } from '@/lib/experienceState';
import styles from './Thaw.module.css';

/* ============================================================================
   THAW — EXPERIENCE

   The career as a signal path. On a wide screen with motion on, the chapter
   holds the viewport for about five screens while a stream of beads runs
   through it and gathers, station by station, into a sculpture of the work
   (the field does that: ParticleField, careerGlyphs.ts). This component owns
   the reading side: each station's text rises in as its sculpture forms and
   leaves as it unwinds, the headline figure counts up with the scroll, a
   timeline under the stations carries a bead in step with the stream, and
   small labels are pinned to each sculpture.

   Scroll snaps to the stations. It holds on every wide screen, reduced
   motion included (owner's call: the owner's Mac has Reduce Motion on, and
   the held view is the one wanted): everything in it is driven by the
   reader's own scroll,
   and under reduced motion the station text only fades, never slides. On
   phones it is simply a list, oldest first, each station with a line
   drawing of its sculpture: no hold, no scrub.
   ========================================================================= */

const HOLD = '(min-width: 900px)';
const LIST = '(max-width: 899px)';

const formatCount = (v: number) => String(Math.round(v));

/** The held chapter's rest points: the stations only (the chapter opens on
    the first; leaving past the last takes scrolling on out of it). */
const STOPS = [...STATION_CENTRES];
const nearestStop = (p: number) => STOPS.reduce((a, c) => (Math.abs(p - c) < Math.abs(p - a) ? c : a));
/* Settle once the reader's input has paused this long (the coast's end is
   already known, so there is no need to wait for it). */
const SETTLE_IDLE_MS = 160;

/* Labels follow their sculpture: ParticleField projects each anchor every
   frame; this moves the label there. Transform and opacity only. */
function followMarks(root: HTMLElement) {
  const marks = gsap.utils.toArray<HTMLElement>('[data-anchor]', root);
  const place = () => {
    for (const el of marks) {
      const m = experienceState.marks[el.dataset.anchor ?? ''];
      if (!m) continue;
      el.style.transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`;
      el.style.opacity = m.o.toFixed(3);
    }
  };
  gsap.ticker.add(place);
  return () => {
    gsap.ticker.remove(place);
    gsap.set(marks, { clearProps: 'all' });
  };
}

/* The order book's price column: levels outward from the best ask and bid. */
function ladderMarks(station: ExperienceStation) {
  const l = station.ladder;
  if (!l) return [];
  const fmt = (v: number) =>
    v.toLocaleString('en-US', { minimumFractionDigits: l.decimals, maximumFractionDigits: l.decimals });
  return Array.from({ length: 8 }, (_, k) => [
    { anchor: `book-a${k}`, text: fmt(l.bestAsk + k * l.tick) },
    { anchor: `book-b${k}`, text: fmt(l.bestBid - k * l.tick) },
  ]).flat();
}

/* The filament's light near a milestone: how close (in progress units) the
   pulse must be before its aura starts to brighten. */
const MILESTONE_REACH = 0.08;
/** The pulse's trail, in px: shortened at the start so it never pokes out
    left of the filament. */
const TRAIL = 140;

export function Thaw() {
  const ref = useRef<HTMLDivElement>(null);
  const chapter = chapters[1];
  const filamentId = useId().replace(/:/g, '');

  useGSAP(
    () => {
      const root = ref.current;
      // The section belongs to Chapter, outside this scope: resolve it by id.
      const section = document.getElementById(chapter.id);
      if (!root || !section) return;

      const mm = gsap.matchMedia();

      /* Either way the chapter is "on" for its whole length, so the field
         holds its own formations through it (SmoothScroll reads data-span). */
      section.dataset.span = 'whole';

      /* The list: the field still shows the station being read. The
         viewport's centre, passing each station's middle, picks the station
         nearest it, so each sculpture is there beside its text. */
      mm.add(LIST, () => {
        const stations = gsap.utils.toArray<HTMLElement>('[data-station]', root);
        let keys: [number, number][] = [];
        const measure = () => {
          const at = (el: Element) => el.getBoundingClientRect().top + window.scrollY;
          const top = at(section);
          keys = [
            [top, 0],
            ...stations.map((el, i): [number, number] => [at(el) + el.offsetHeight / 2, STATION_CENTRES[i]]),
            [top + section.offsetHeight, 1],
          ];
        };
        const update = () => {
          const focus = window.scrollY + window.innerHeight / 2;
          let p = focus <= keys[0][0] ? 0 : 1;
          for (let i = 0; i < keys.length - 1; i++) {
            const [a, pa] = keys[i];
            const [b, pb] = keys[i + 1];
            if (focus >= a && focus <= b) {
              p = pa + ((focus - a) / (b - a || 1)) * (pb - pa);
              break;
            }
          }
          /* Settle on a station, never between two: the field's damping
             then plays the morph through in about a second. Following the
             scroll continuously parked the field on a half-and-half blend
             of two sculptures whenever the reader stopped between them. */
          experienceState.progress =
            p < 0.1 ? 0 : p > 0.9 ? 1 : STATION_CENTRES.reduce((a, c) => (Math.abs(p - c) < Math.abs(p - a) ? c : a));
        };
        measure();
        const st = ScrollTrigger.create({
          trigger: section,
          start: 'top bottom',
          end: 'bottom top',
          onUpdate: update,
          onRefresh: () => {
            measure();
            update();
          },
          onLeave: () => (experienceState.progress = 1),
          onLeaveBack: () => (experienceState.progress = 0),
        });
        update();
        // Labels on the sculptures too, where there is room beside the list.
        const unfollow = window.matchMedia('(min-width: 900px)').matches ? followMarks(root) : () => {};
        return () => {
          st.kill();
          unfollow();
          experienceState.progress = 0;
        };
      });

      mm.add(HOLD, () => {
        section.dataset.layout = 'pinned';
        // Under reduced motion the station text fades in place.
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const rise = still ? 0 : 28;
        const sink = still ? 0 : -18;

        const stations = gsap.utils.toArray<HTMLElement>('[data-station]', root);
        const nodes = gsap.utils.toArray<HTMLButtonElement>('[data-node]', root);
        const track = root.querySelector<HTMLElement>('[data-track]');
        const fill = root.querySelector<HTMLElement>('[data-fill]');
        const fillInner = root.querySelector<HTMLElement>('[data-fill-inner]');
        const bead = root.querySelector<HTMLElement>('[data-bead]');
        const aura = root.querySelector<HTMLElement>('[data-aura]');
        const trail = root.querySelector<HTMLElement>('[data-trail]');
        const counts = stations.map((el) => el.querySelector<HTMLElement>('[data-count]'));
        counts.forEach((el) => el && (el.textContent = '0'));

        let active = -1;
        const setActive = (p: number) => {
          let best = 0;
          STATION_CENTRES.forEach((c, i) => {
            if (Math.abs(p - c) < Math.abs(p - STATION_CENTRES[best])) best = i;
          });
          if (best === active) return;
          active = best;
          nodes.forEach((n, i) => {
            n.toggleAttribute('aria-current', i === best);
            // Milestones already passed keep a quiet mark of it.
            n.toggleAttribute('data-done', i < best);
          });
        };

        const st = ScrollTrigger.create({
          trigger: section,
          start: 'top top',
          end: 'bottom bottom',
          onUpdate: (self) => {
            experienceState.progress = self.progress;
            setActive(self.progress);
          },
          // onUpdate stops when the trigger is inactive: pin the ends.
          onLeave: () => (experienceState.progress = 1),
          onLeaveBack: () => (experienceState.progress = 0),
          /* Settle on the NEAREST station when the scroll stops. GSAP's
             default snap is directional and projects the scroll's speed, so
             the slightest nudge past a station sent the reader on to the
             next one (owner: "2024-26 scrolls over too fast to 2026-").
             Now a small scroll settles back, and moving on takes scrolling
             past the halfway point between two stations. The delay keeps
             the snap from starting while a smooth scroll is still
             coasting. */
          snap: {
            // Under Lenis this stands down (returns where it is) and the
            // scrollEnd listener below settles through Lenis instead.
            snapTo: (value: number) => (smoothScrollActive() ? value : nearestStop(value)),
            directional: false,
            inertia: false,
            duration: { min: 0.35, max: 0.9 },
            delay: 0.15,
            ease: 'power2.inOut',
          },
        });

        /* With Lenis running, settle on the nearest station through Lenis
           itself, and early: as soon as the reader's input has paused and
           the coast has faded to a crawl, not after it has stopped dead
           (waiting for scrollEnd held the page off-station for ~1.5 s,
           owner: "make the settle trigger sooner"). scrollEnd stays as a
           backstop. */
        const settle = () => {
          const state = smoothScrollState();
          if (!smoothScrollActive() || !st.isActive || state.settling) return;
          // Decided from where the coast will END (Lenis's target), so a
          // scroll past halfway that is still coasting goes on, not back.
          const span = st.end - st.start;
          const ahead = Math.min(Math.max((state.target - st.start) / span, 0), 1);
          if (state.target > st.end || state.target < st.start) return; // leaving the chapter
          const y = st.start + nearestStop(ahead) * span;
          const off = Math.abs(window.scrollY - y);
          if (off < 2) return;
          settleTo(y, Math.min(Math.max(off / 900, 0.4), 0.9));
        };
        ScrollTrigger.addEventListener('scrollEnd', settle);
        let lastInput = 0;
        const onInput = () => (lastInput = performance.now());
        window.addEventListener('wheel', onInput, { passive: true });
        window.addEventListener('touchmove', onInput, { passive: true });
        window.addEventListener('keydown', onInput);
        const early = () => {
          if (!smoothScrollActive() || !lastInput) return;
          const idle = performance.now() - lastInput;
          if (idle < SETTLE_IDLE_MS) return;
          lastInput = 0; // once per gesture
          settle();
        };
        gsap.ticker.add(early);

        /* The reading side, scrubbed against the same span. Positions are in
           progress units: the timeline is exactly 1 long. */
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });
        tl.set({}, {}, 1);
        /* The lit filament is revealed by two opposing translates (a window
           sliding right over a strip sliding back), not by scaleX: transform
           only, and its blurred glow is never stretched. The pulse rides the
           same scrubbed span, so it and the light it leaves never part. */
        if (fill && fillInner) {
          // x pinned too: under reduced motion this setup runs twice, and the
          // second run read the first one's transform back in as a stray px x.
          tl.fromTo(fill, { xPercent: -100, x: 0 }, { xPercent: 0, x: 0, duration: 1 }, 0);
          tl.fromTo(fillInner, { xPercent: 100, x: 0 }, { xPercent: 0, x: 0, duration: 1 }, 0);
        }
        if (bead && track) tl.fromTo(bead, { x: 0 }, { x: () => track.offsetWidth, duration: 1 }, 0);
        // The timeline leaves with the last station, before the shell lets go.
        const timeline = root.querySelector<HTMLElement>('[data-timeline]');
        if (timeline) tl.fromTo(timeline, { opacity: 1 }, { opacity: 0, duration: 0.05, immediateRender: false }, 0.95);

        stations.forEach((el, i) => {
          const c = STATION_CENTRES[i];
          const station = experience[i];
          const parts = el.querySelectorAll('[data-part]');
          const rules = el.querySelectorAll('[data-rule]');
          /* Hidden up front, explicitly: a staggered fromTo inside a
             timeline only renders its first element's start immediately,
             and the other stations' text sat on top of the first. */
          // The first station is already there as the chapter arrives.
          if (i === 0) {
            gsap.set(parts, { opacity: 1, y: 0 });
            gsap.set(rules, { scaleX: 1 });
          } else {
            gsap.set(parts, { opacity: 0, y: rise });
            gsap.set(rules, { scaleX: 0 });
            tl.to(parts, { opacity: 1, y: 0, duration: 0.07, stagger: 0.01, ease: 'power2.out' }, c - 0.12);
            tl.to(rules, { scaleX: 1, duration: 0.08, stagger: 0.012, ease: 'power2.inOut' }, c - 0.09);
          }
          // Held a little past the station before fading, so the longer
          // travel between stations doesn't leave the column empty for long.
          tl.to(parts, { opacity: 0, y: sink, duration: 0.05, stagger: 0.006, ease: 'power1.in' }, c + 0.09);
          tl.to(rules, { scaleX: 0, duration: 0.05, ease: 'power1.in' }, c + 0.095);
        });

        const unfollow = followMarks(root);

        /* The figures count up as their station arrives, read straight
           from the scroll each frame, so they can never stick part-way. */
        const shown = counts.map(() => -1);
        let glow = -1;
        let reach = -1;
        const place = () => {
          /* The pulse's light, from where the pulse actually is (the scrubbed
             timeline, not the raw scroll): its aura gathers as it nears a
             milestone, and its trail is cut short at the filament's start. */
          const q = tl.progress();
          const near = Math.max(
            ...STATION_CENTRES.map((c) => Math.max(0, 1 - Math.abs(q - c) / MILESTONE_REACH)),
          );
          const g = Math.round(near * near * (3 - 2 * near) * 100) / 100;
          if (aura && g !== glow) {
            glow = g;
            gsap.set(aura, { opacity: 0.45 + 0.55 * g, scale: 0.85 + 0.35 * g });
          }
          const r = track ? Math.round(Math.min(1, (q * track.offsetWidth) / TRAIL) * 100) / 100 : 1;
          if (trail && r !== reach) {
            reach = r;
            gsap.set(trail, { scaleX: r });
          }
          const p = experienceState.progress;
          counts.forEach((el, i) => {
            const target = experience[i].metric.value;
            if (!el || typeof target !== 'number') return;
            const t = Math.min(Math.max((p - (STATION_CENTRES[i] - 0.11)) / 0.09, 0), 1);
            const v = Math.round(target * (1 - Math.pow(1 - t, 3)));
            if (v !== shown[i]) {
              shown[i] = v;
              el.textContent = formatCount(v);
            }
          });
        };
        gsap.ticker.add(place);

        const jumps = nodes.map((node, i) => {
          const go = () => scrollTo(st.start + STATION_CENTRES[i] * (st.end - st.start));
          node.addEventListener('click', go);
          return () => node.removeEventListener('click', go);
        });

        // The section just grew five screens tall: re-measure everything below.
        const raf = requestAnimationFrame(() => ScrollTrigger.refresh());

        return () => {
          cancelAnimationFrame(raf);
          gsap.ticker.remove(place);
          unfollow();
          jumps.forEach((off) => off());
          ScrollTrigger.removeEventListener('scrollEnd', settle);
          gsap.ticker.remove(early);
          window.removeEventListener('wheel', onInput);
          window.removeEventListener('touchmove', onInput);
          window.removeEventListener('keydown', onInput);
          st.kill();
          tl.scrollTrigger?.kill();
          tl.kill();
          delete section.dataset.layout;
          experienceState.progress = 0;
          counts.forEach((el, i) => el && (el.textContent = String(experience[i].metric.value)));
          gsap.set(
            [
              ...stations.flatMap((s) => Array.from(s.querySelectorAll('[data-part], [data-rule]'))),
              fill,
              fillInner,
              bead,
              aura,
              trail,
              timeline,
            ].filter(Boolean),
            { clearProps: 'all' },
          );
          nodes.forEach((n) => {
            n.removeAttribute('aria-current');
            n.removeAttribute('data-done');
          });
          requestAnimationFrame(() => ScrollTrigger.refresh());
        };
      });

      return () => {
        mm.revert();
        delete section.dataset.span;
      };
    },
    { scope: ref },
  );

  return (
    <Chapter id={chapter.id} title={chapter.title} caption={chapter.caption} className={styles.chapter}>
      <div ref={ref} className={styles.stage}>
        <ol className={styles.stations}>
          {experience.map((station, i) => (
            <li key={station.id} className={styles.station} data-station={i}>
              <Station station={station} />
            </li>
          ))}
        </ol>

        <nav className={styles.timeline} aria-label="Career timeline" data-timeline>
          <div className={styles.track} data-track>
            {/* The lit filament: a window sliding right over a strip sliding
                back (see the timeline above). Glow, stroke and core are
                drawn once; only the two translates move. */}
            <span className={styles.lit} data-fill aria-hidden="true">
              <span className={styles.litStrip} data-fill-inner>
                <svg className={styles.filament} width="100%" height="100%">
                  <defs>
                    {/* userSpaceOnUse for both: a horizontal line has a
                        zero-height bounding box, and a gradient or filter
                        sized from it paints nothing. */}
                    <linearGradient id={`${filamentId}-lit`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100%" y2="0">
                      <stop offset="0%" style={{ stopColor: 'var(--c-filament-dim)' }} />
                      <stop offset="100%" style={{ stopColor: 'var(--c-filament)' }} />
                    </linearGradient>
                    <filter
                      id={`${filamentId}-glow`}
                      filterUnits="userSpaceOnUse"
                      x="0"
                      y="0"
                      width="100%"
                      height="100%"
                    >
                      <feGaussianBlur stdDeviation="2.4" />
                    </filter>
                  </defs>
                  <line
                    className={styles.filamentGlow}
                    x1="0"
                    y1="50%"
                    x2="100%"
                    y2="50%"
                    filter={`url(#${filamentId}-glow)`}
                  />
                  <line className={styles.filamentLit} x1="0" y1="50%" x2="100%" y2="50%" stroke={`url(#${filamentId}-lit)`} />
                  <line className={styles.filamentCore} x1="0" y1="50%" x2="100%" y2="50%" />
                </svg>
              </span>
            </span>

            {/* The pulse: a point of energy travelling the strand. */}
            <span className={styles.pulse} data-bead aria-hidden="true">
              <span className={styles.trail} data-trail />
              <span className={styles.aura} data-aura />
              <span className={styles.halo} />
              <span className={styles.core} />
            </span>
            {experience.map((station, i) => (
              <button
                key={station.id}
                type="button"
                className={styles.node}
                data-node
                style={{ '--at': STATION_CENTRES[i] } as CSSProperties}
                aria-label={`${station.companies.map((c) => c.name).join(' and ')}, ${station.years}`}
              >
                <span className={styles.nodeDot} aria-hidden="true" />
                <span className={styles.nodeYears}>{station.years}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className={styles.marks} aria-hidden="true">
          {experience.flatMap((station) =>
            station.marks.map((mark) => (
              <span key={mark.anchor} className={styles.mark} data-anchor={mark.anchor}>
                <span className={styles.markDot} />
                {mark.text}
              </span>
            )),
          )}
          {experience.flatMap((station) =>
            ladderMarks(station).map((mark) => (
              <span key={mark.anchor} className={styles.price} data-anchor={mark.anchor}>
                <span className={styles.priceText}>{mark.text}</span>
              </span>
            )),
          )}
        </div>
      </div>
    </Chapter>
  );
}

function Station({ station }: { station: ExperienceStation }) {
  const { metric } = station;
  const several = station.companies.length > 1;
  return (
    <article className={styles.card}>
      <div className={styles.icon} aria-hidden="true">
        <GlyphIcon glyph={station.glyph} />
      </div>

      <h3 className={styles.company} data-part>
        {station.companies.map((c, i) => (
          <span key={c.name}>
            {i > 0 && <span className={styles.joiner}> · </span>}
            {c.name}
          </span>
        ))}
      </h3>

      <ul className={styles.roster} data-part>
        {station.companies.map((c) => (
          <li key={c.name} className={styles.rosterRow}>
            <span>
              {c.role}
              {several && <span className={styles.rosterAt}>, {c.name}</span>}
            </span>
            <span className={styles.period}>{c.period}</span>
          </li>
        ))}
      </ul>

      <p className={styles.metric} data-part>
        <span className={styles.metricValue}>
          {metric.prefix}
          {/* Only a figure counts up; a word is simply there. */}
          {typeof metric.value === 'number' ? <span data-count>{metric.value}</span> : metric.value}
          {metric.suffix}
        </span>
        <span className={styles.metricLabel}>{metric.label}</span>
      </p>

      <ul className={styles.facts}>
        {station.facts.map((fact) => (
          <li key={fact.text} className={styles.fact}>
            <span className={styles.factRule} data-rule aria-hidden="true" />
            <span className={styles.factText} data-part>
              {fact.from && <span className={styles.from}>{fact.from}</span>}
              {fact.text}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}

/* Line drawings of the three sculptures, for the list layout. Drawn on a
   48-unit grid in one stroke weight; the live part of each in the accent. */
function GlyphIcon({ glyph }: { glyph: ExperienceGlyph }) {
  if (glyph === 'pipeline') {
    return (
      <svg viewBox="0 0 48 48" className={styles.iconSvg}>
        <circle cx="7" cy="11" r="3" />
        <circle cx="7" cy="37" r="3" />
        <path className={styles.iconLive} d="M10 11c7 0 7 13 13 13M10 37c7 0 7-13 13-13h7" />
        <ellipse cx="38" cy="13" rx="7" ry="2.5" />
        <path d="M31 13v22c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V13M31 20.5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5M31 28c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
      </svg>
    );
  }
  if (glyph === 'book') {
    return (
      <svg viewBox="0 0 48 48" className={styles.iconSvg}>
        <path d="M6 4v40" />
        <path d="M10 7h32M10 12h26M10 17h20" />
        <path d="M10 24h30" strokeDasharray="2 3" />
        <path className={styles.iconLive} d="M10 31h22M10 36h28M10 41h34" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={styles.iconSvg}>
      <circle cx="18" cy="24" r="14" />
      <circle cx="18" cy="24" r="10.5" />
      <circle cx="18" cy="24" r="5" />
      <path d="M18 19v-3M18 29v3M13 24h-3M23 24h3" />
      <path className={styles.iconLive} d="M32 24c4 0 5-9 9-9M32 24h9M32 24c4 0 5 9 9 9" />
      <ellipse cx="44" cy="15" rx="2.5" ry="1" />
      <ellipse cx="44" cy="24" rx="2.5" ry="1" />
      <ellipse cx="44" cy="33" rx="2.5" ry="1" />
    </svg>
  );
}
