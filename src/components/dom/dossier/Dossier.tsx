'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap, useGSAP } from '@/lib/gsap';
import { projects } from '@/config/content';
import { archiveState, dossier, useDossier } from '@/lib/archiveState';
import { setScrollLocked } from '../SmoothScroll';
import { layout } from './layout';
import { Diagram } from './Diagram';
import { Inspector } from './Inspector';
import { sameFocus, trace, type Focus } from './graph';
import { usePackets, type PacketTrace } from './usePackets';
import { useLive } from './live/useLive';
import { applyCamera, buildWalk, IDENTITY, stepTrace, type Camera } from './walkthrough';
import { Transport } from './Transport';
import { usePinchZoom } from './usePinchZoom';
import styles from './Dossier.module.css';

/* ============================================================================
   DOSSIER

   A project's architecture, opened over the whole page. Not a card: the page
   fogs over (a heavy blur, cleared towards the centre) and the diagram stands
   in the fog. The clicked crystal glides to centre frame behind it
   (CrystalGallery) and reads through the blur as a cold glow under the
   diagram.

   Once the fog has settled the background canvas stops rendering
   (`archiveState.covered`, read by Scene): under that blur a frozen frame
   is indistinguishable, and the blur no longer re-filters a live WebGL frame
   every frame. It resumes the moment the dossier starts to close, so the
   crystal glides home during the exit.

   Desktop lays the diagram across the room, scaled to fit between header and
   reading band. Phones turn it on its side into bands (layout.ts) so the
   whole system fits one screen, pinch to zoom (usePinchZoom), and have no
   walkthrough (owner's call); the reading band scrolls up beneath.
   ========================================================================= */

const PHONE = '(max-width: 899px)';
/** Open transition plus the crystal's glide to centre. */
const SETTLE_MS = 1600;

const KINDS = ['source', 'core', 'model', 'store', 'sink'] as const;

const FOCUSABLE = 'button, [href], [tabindex]:not([tabindex="-1"])';

/** Space between a node and its inspector card, and the card's margin from
    the window edge. */
const CARD_GAP = 16;

/** Projects whose walkthrough has autoplayed this visit (owner's call: the
    first open plays it, later opens start in explore with a replay). */
const PLAYED = new Set<string>();

/** A hover only hands the walkthrough over if the pointer really moved
    since it began: Chrome sends synthetic moves when the zooming diagram
    slides a node under a resting cursor, and the diagram appears under the
    very cursor that clicked the crystal; either would end it at once. */
const REAL_INPUT_MS = 150;

const pad = (n: number) => String(n).padStart(2, '0');

/** Leaving a node waits this long before letting go of the trace, so
    gliding to a neighbour hands the trace over instead of the whole diagram
    flashing back to rest in the gap between them. */
const HOVER_RELEASE_MS = 160;

export function Dossier() {
  const openId = useDossier();

  /* While closing, the last project stays on screen until its exit has
     played. Derived during render (React's "adjust state on prop change"),
     so the closing frame never unmounts for a frame first. */
  /* Starts from null, not openId: the host mounts this on the first open,
     so openId is already set at mount, and the open must still register
     (entrance, autoplay) rather than be taken as the resting state. */
  const [prevOpen, setPrevOpen] = useState<string | null>(null);
  const [lingering, setLingering] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  /* What the visitor has in hand: a hover (pointer or keyboard) wins over a
     pin (click, tap, Enter). */
  const [hover, setHover] = useState<Focus | null>(null);
  const [pinned, setPinned] = useState<Focus | null>(null);

  /* The walkthrough: `walkRun` (re)builds it, `delayed` waits for the
     entrance to finish first (the autoplay on first open). */
  const [walking, setWalking] = useState(false);
  const [walkRun, setWalkRun] = useState(0);
  const [delayed, setDelayed] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [marks, setMarks] = useState<number[]>([]);

  if (openId !== prevOpen) {
    setPrevOpen(openId);
    setLingering(openId === null ? prevOpen : null);
    if (openId !== null) setSession((s) => s + 1);
    setHover(null);
    setPinned(null);
    const script = projects.find((p) => p.id === openId)?.architecture.walkthrough;
    // The walkthrough is a desktop thing: phones open straight into the diagram.
    const autoplay =
      !!openId && !!script?.length && !PLAYED.has(openId) && !window.matchMedia(PHONE).matches;
    setWalking(autoplay);
    setDelayed(autoplay);
    setStep(0);
    if (autoplay) setWalkRun((r) => r + 1);
  }
  const focus = hover ?? pinned;

  // The card keeps its last content while it fades out.
  const [shown, setShown] = useState<Focus | null>(null);
  if (focus && !sameFocus(focus, shown)) setShown(focus);
  const shownId = openId ?? lingering;
  const project = useMemo(() => projects.find((p) => p.id === shownId) ?? null, [shownId]);

  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const onChange = () => {
      setPhone(mq.matches);
      if (mq.matches) setWalking(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const geometry = useMemo(
    () => (project ? layout(project.architecture, phone) : null),
    [project, phone],
  );

  const steps = project?.architecture.walkthrough ?? null;
  const traced = useMemo(() => {
    if (!project) return null;
    if (walking && steps?.[step]) return stepTrace(steps[step]);
    return trace(project.architecture, focus);
  }, [project, focus, walking, steps, step]);

  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cellRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const camRef = useRef<Camera>({ ...IDENTITY });
  const titleId = useId();
  const inspectorId = useId();

  /* Packets read the trace every frame, so it reaches them through a ref. */
  const packetTrace = useRef<PacketTrace>({ tracing: false, edges: {} });
  useEffect(() => {
    packetTrace.current = { tracing: !!traced, edges: traced?.edges ?? {} };
  }, [traced]);
  const arriveRef = useRef<((key: string) => void) | null>(null);
  usePackets(svgRef, packetTrace, arriveRef, geometry);
  useLive(svgRef, project?.architecture ?? null, arriveRef, geometry);
  const { zoomed, reset: resetZoom } = usePinchZoom(cellRef, svgRef, camRef, geometry, phone && !!project);

  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;

  /* Place the desktop card beside its node (or above an edge's midpoint),
     on whichever side has room, kept inside the window. It glides between
     nodes; on first appearance it is placed without travelling. */
  const cardWasOpen = useRef(false);
  const placeCard = useCallback(() => {
    const card = cardRef.current;
    const cell = cellRef.current;
    const svg = svgRef.current;
    if (!card || !cell || !svg || phone || !shown) return;

    const c = cell.getBoundingClientRect();
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const minX = CARD_GAP - c.left;
    const maxX = window.innerWidth - CARD_GAP - cw - c.left;
    // Never over the header: the card stays below the diagram's top edge.
    const minY = 0;
    const maxY = window.innerHeight - CARD_GAP - ch - c.top;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

    let x: number;
    let y: number;
    let side: string;
    let leader = 0;

    if (shown.kind === 'node') {
      const box = svg.querySelector(`[data-node-id="${shown.id}"] rect`);
      if (!box) return;
      const r = box.getBoundingClientRect();
      const rx = r.left - c.left;
      const ry = r.top - c.top;
      if (rx + r.width + CARD_GAP + cw <= maxX + cw) {
        x = rx + r.width + CARD_GAP;
        side = 'right';
      } else {
        x = rx - CARD_GAP - cw;
        side = 'left';
      }
      y = clamp(ry - CARD_GAP, minY, maxY);
      leader = ry + r.height / 2 - y;
    } else {
      const path = svg.querySelector<SVGPathElement>(`[data-edge-path="${shown.key}"]`);
      const ctm = path?.getScreenCTM();
      if (!path || !ctm) return;
      const mid = path.getPointAtLength(path.getTotalLength() / 2);
      const p = new DOMPoint(mid.x, mid.y).matrixTransform(ctm);
      x = clamp(p.x - c.left - cw / 2, minX, maxX);
      if (p.y - ch - CARD_GAP > c.top) {
        y = p.y - c.top - ch - CARD_GAP;
        side = 'above';
      } else {
        y = p.y - c.top + CARD_GAP;
        side = 'below';
      }
    }

    if (!cardWasOpen.current) {
      card.style.transition = 'opacity var(--d-fast) var(--e-out)';
      requestAnimationFrame(() => {
        card.style.transition = '';
      });
    }
    card.style.setProperty('--x', `${Math.round(x)}px`);
    card.style.setProperty('--y', `${Math.round(y)}px`);
    card.style.setProperty('--leader-y', `${Math.round(leader)}px`);
    card.dataset.side = side;
  }, [shown, phone]);

  useLayoutEffect(() => {
    placeCard();
    cardWasOpen.current = !!focus;
  }, [placeCard, focus]);

  useEffect(() => {
    window.addEventListener('resize', placeCard);
    return () => window.removeEventListener('resize', placeCard);
  }, [placeCard]);

  /* Real input, for the walkthrough's hand-off: a pointer that actually
     moved, or a key. */
  const lastInput = useRef(0);
  useEffect(() => {
    const mark = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof PointerEvent && e.movementX === 0 && e.movementY === 0) return;
      lastInput.current = performance.now();
    };
    window.addEventListener('pointermove', mark, { passive: true });
    window.addEventListener('keydown', mark);
    return () => {
      window.removeEventListener('pointermove', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);

  const walkStart = useRef(0);
  const walkingRef = useRef(walking);
  walkingRef.current = walking;
  const handOff = useCallback(() => setWalking(false), []);

  const release = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (release.current !== null) window.clearTimeout(release.current);
    },
    [],
  );
  const onHover = useCallback((f: Focus | null) => {
    if (walkingRef.current) {
      const moved = lastInput.current > walkStart.current;
      if (!f || !moved || performance.now() - lastInput.current > REAL_INPUT_MS) return;
      setWalking(false);
    }
    if (release.current !== null) {
      window.clearTimeout(release.current);
      release.current = null;
    }
    if (f) setHover(f);
    else
      release.current = window.setTimeout(() => {
        release.current = null;
        setHover(null);
      }, HOVER_RELEASE_MS);
  }, []);
  const onPin = useCallback((f: Focus) => {
    setWalking(false);
    setPinned((p) => (sameFocus(p, f) ? null : f));
  }, []);
  const onBackground = useCallback(() => {
    setWalking(false);
    setPinned(null);
  }, []);

  /* Build and run the walkthrough. Ending it (hand-off, skip, or the last
     step) eases the camera back out to the whole system. */
  useEffect(() => {
    const svg = svgRef.current;
    if (!walking || !svg || !steps?.length || !geometry || !project) return;
    const camera = svg.querySelector<SVGGElement>('[data-camera]');
    const label = svg.querySelector<SVGTextElement>('[data-tag-label]');
    const tags = Array.from(svg.querySelectorAll<SVGGElement>('[data-tag]'));
    if (!camera || !label) return;

    gsap.killTweensOf(camRef.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { tl, marks: m } = buildWalk(steps, {
      svg,
      camera,
      cam: camRef.current,
      tags,
      label,
      geometry,
      reduced,
      onStep: setStep,
      onProgress: (p) => {
        const input = scrubRef.current;
        if (!input) return;
        input.value = String(Math.round(p * 1000));
        input.parentElement?.style.setProperty('--p', p.toFixed(4));
      },
      onDone: () => setWalking(false),
    });
    tlRef.current = tl;
    walkStart.current = performance.now();
    setMarks(m);
    PLAYED.add(project.id);

    const start = gsap.delayedCall(delayed ? 1.6 : 0.15, () => {
      tl.play();
      setPlaying(true);
    });

    return () => {
      start.kill();
      tl.kill();
      tlRef.current = null;
      setPlaying(false);
      gsap.to(tags, { opacity: 0, duration: 0.3, overwrite: true });
      gsap.to(camera, { opacity: 1, duration: 0.2, overwrite: true });
      gsap.to(camRef.current, {
        ...IDENTITY,
        duration: 0.9,
        ease: 'power3.inOut',
        onUpdate: () => applyCamera(camera, camRef.current),
      });
    };
  }, [walking, walkRun, delayed, steps, geometry, project]);

  const togglePlay = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    if (tl.paused() || !tl.isActive()) {
      tl.play();
      setPlaying(true);
    } else {
      tl.pause();
      setPlaying(false);
    }
  }, []);

  /* Scrubbing pauses; it never reaches the very end, which would count as
     the walkthrough finishing and hand it over. */
  const seek = useCallback((p: number) => {
    const tl = tlRef.current;
    if (!tl) return;
    tl.pause();
    tl.progress(Math.min(p, 0.999));
    setPlaying(false);
  }, []);

  const seekStep = useCallback(
    (delta: number) => {
      const target = marks[Math.max(0, Math.min(marks.length - 1, step + delta))];
      if (target !== undefined) seek(target + 0.0005);
    },
    [marks, step, seek],
  );

  const replay = useCallback(() => {
    setHover(null);
    setPinned(null);
    setDelayed(false);
    setStep(0);
    setWalking(true);
    setWalkRun((r) => r + 1);
  }, []);

  const keys = useRef({ togglePlay, seekStep });
  keys.current = { togglePlay, seekStep };

  /* While open: the page holds still, Escape closes, Tab stays inside, and
     focus goes back to whatever opened it. */
  const open = openId !== null;
  useEffect(() => {
    if (!open) return;

    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    setScrollLocked(true);
    // The room itself takes focus, not Close: Space must pause the
    // walkthrough, and on a focused Close button it would close instead.
    rootRef.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Escape steps back one layer at a time: the walkthrough, then a
        // pinned node, then the dossier itself.
        if (walkingRef.current) setWalking(false);
        else if (pinnedRef.current) setPinned(null);
        else dossier.close();
        return;
      }
      if (walkingRef.current) {
        const t = e.target as HTMLElement | null;
        const typing = t?.closest('button, input');
        if (e.key === ' ' && !typing) {
          e.preventDefault();
          keys.current.togglePlay();
          return;
        }
        if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !typing) {
          e.preventDefault();
          keys.current.seekStep(e.key === 'ArrowRight' ? 1 : -1);
          return;
        }
      }
      if (e.key !== 'Tab' || !rootRef.current) return;
      const items = Array.from(rootRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !rootRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !rootRef.current.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);

    const settle = window.setTimeout(() => {
      archiveState.covered = true;
    }, SETTLE_MS);

    return () => {
      window.clearTimeout(settle);
      archiveState.covered = false;
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = previous;
      setScrollLocked(false);
      returnTo?.focus({ preventScroll: true });
    };
  }, [open]);

  /* Enter. Start states are set explicitly before the timeline is built: a
     staggered fromTo only renders its first element's start immediately. */
  useGSAP(
    () => {
      if (!session || !rootRef.current) return;
      const q = gsap.utils.selector(rootRef);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const rise = reduced ? 0 : 1;

      const veil = q('[data-veil]');
      const frame = q('[data-frame]');
      const head = q('[data-rise]');
      const lanes = q('[data-anim="lane"]');
      const nodes = q('[data-anim="node"]');
      const edges = gsap.utils.toArray<SVGPathElement>(q('[data-anim="edge"]'));
      const packets = q('[data-anim="packet"]');
      const band = q('[data-band]');

      gsap.set(veil, { opacity: 0 });
      gsap.set(frame, { opacity: 1, y: 0 });
      gsap.set(head, { opacity: 0, y: 16 * rise });
      gsap.set(lanes, { opacity: 0 });
      gsap.set(nodes, { opacity: 0, y: 18 * rise, scale: reduced ? 1 : 0.96, transformOrigin: '50% 50%' });
      gsap.set(packets, { opacity: 0 });
      gsap.set(band, { opacity: 0, y: 12 * rise });
      edges.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: reduced ? 0 : length });
      });

      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.to(veil, { opacity: 1, duration: 0.7, ease: 'power2.out' })
        .to(head, { opacity: 1, y: 0, duration: 0.8, stagger: 0.06 }, 0.2)
        .to(lanes, { opacity: 1, duration: 0.6, stagger: 0.05 }, 0.35)
        .to(nodes, { opacity: 1, y: 0, scale: 1, duration: 0.8, stagger: 0.035 }, 0.45);

      // Lengths are measured, so a long return route takes longer to draw.
      if (!reduced) {
        edges.forEach((path, i) => {
          tl.to(path, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, 0.75 + i * 0.045);
        });
      }

      // Hand the dash back to CSS (feedback routes are dashed).
      tl.set(edges, { clearProps: 'strokeDasharray,strokeDashoffset' })
        .to(packets, { opacity: 1, duration: 0.6, stagger: 0.03 }, '>-0.3')
        .to(band, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08 }, 0.9);

      return () => tl.kill();
    },
    { scope: rootRef, dependencies: [session] },
  );

  /* Exit: the room fades and lifts away, then the fog thins. */
  useEffect(() => {
    if (openId !== null || lingering === null || !rootRef.current) return;
    const q = gsap.utils.selector(rootRef);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tl = gsap
      .timeline({ onComplete: () => setLingering(null) })
      .to(q('[data-frame]'), { opacity: 0, y: reduced ? 0 : -12, duration: 0.35, ease: 'power2.in' })
      .to(q('[data-veil]'), { opacity: 0, duration: 0.55, ease: 'power2.out' }, '-=0.1');
    return () => {
      tl.kill();
    };
  }, [openId, lingering]);

  if (!project || !geometry) return null;

  const arch = project.architecture;

  /* A click on the fog itself (not on anything standing in it) lets go of a
     pinned node first, then closes. */
  const onFogClick = (e: React.MouseEvent) => {
    if (!open || !(e.target instanceof HTMLElement) || e.target.dataset.fog === undefined) return;
    if (walking) setWalking(false);
    else if (pinned) setPinned(null);
    else dossier.close();
  };

  const transport = steps?.length ? (
    <Transport
      ref={scrubRef}
      walking={walking}
      playing={playing}
      step={step}
      total={steps.length}
      marks={marks}
      onToggle={togglePlay}
      onSeek={seek}
      onExplore={handOff}
      onReplay={replay}
    />
  ) : null;

  /* While walking: the step's caption and the player. Desktop sets it in
     the reading band in place of the blurb; phones pin it to the bottom of
     the screen, since the room scrolls to each step. */
  const walkPanel =
    walking && steps?.[step] ? (
      <div className={styles.walk} data-band>
        <p className={`u-mono ${styles.stepNo}`}>
          Step {pad(step + 1)} / {pad(steps.length)}
        </p>
        <p key={step} className={styles.caption} aria-live="polite">
          {steps[step].caption}
        </p>
        {transport}
      </div>
    ) : null;

  const inspector = (
    <Inspector
      ref={cardRef}
      id={inspectorId}
      arch={arch}
      focus={shown}
      open={!!focus}
      sheet={phone}
      onDismiss={() => {
        setPinned(null);
        setHover(null);
      }}
    />
  );

  return (
    <div
      ref={rootRef}
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onFogClick}
      tabIndex={-1}
      data-closing={open ? undefined : ''}
      data-walking={walking ? '' : undefined}
    >
      <div className={styles.veil} data-veil data-fog aria-hidden="true" />

      <div ref={frameRef} className={styles.frame} data-frame data-fog>
        <header className={styles.head} data-fog>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title} data-rise>
              {project.title}
            </h2>
            <p className={styles.sub} data-rise>
              <span className="u-mono">{project.role}</span>
              <span className={styles.dot} aria-hidden="true" />
              <span className="u-mono">{project.year}</span>
              {/* Dot and codename wrap together: a dot never ends a line. */}
              <span className={styles.tail}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={`u-mono ${styles.codename}`}>{project.codename}</span>
              </span>
            </p>
          </div>

          <button ref={closeRef} type="button" className={styles.close} onClick={() => dossier.close()} data-rise>
            <span>Close</span>
            <kbd className={styles.key}>Esc</kbd>
            <svg className={styles.closeIcon} viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4 L12 12 M12 4 L4 12" />
            </svg>
          </button>
        </header>

        <div
          ref={cellRef}
          className={phone ? styles.diagramPhone : styles.diagramAcross}
          /* Phones: the box takes the diagram's own shape, so it fills the
             width. An explicit height, not aspect-ratio: the room's grid
             sized the row before the ratio resolved and the zoom bar landed
             on the diagram. The width is the room's: the screen less its
             two side paddings. */
          style={
            phone
              ? { height: `calc((100vw - 2 * var(--s-2)) * ${(geometry.height / geometry.width).toFixed(4)})` }
              : undefined
          }
          data-fog
        >
          <Diagram
            ref={svgRef}
            geometry={geometry}
            label={`Architecture of ${project.title}`}
            trace={traced}
            pinned={pinned}
            describedBy={inspectorId}
            onHover={onHover}
            onPin={onPin}
            onBackground={onBackground}
            walking={walking}
          />
          {!phone && inspector}
        </div>

        {phone && (
          <div className={styles.zoomBar}>
            <span className={`u-mono ${styles.zoomHint}`}>Pinch to zoom · tap a box</span>
            {zoomed && (
              <button type="button" className={styles.zoomReset} onClick={resetZoom}>
                Fit
              </button>
            )}
          </div>
        )}

        <footer className={styles.band} data-fog>
          {walkPanel ? (
            walkPanel
          ) : (
            <div className={styles.intro} data-band>
              <p className={styles.blurb}>{project.blurb}</p>
              {!walking && !phone && transport}
            </div>
          )}

          <ul className={styles.notes} data-band>
            {arch.notes.map((note) => (
              <li key={note} className={styles.note}>
                {note}
              </li>
            ))}
          </ul>

          <div className={styles.meta} data-band>
            <ul className={styles.stack} aria-label="Stack">
              {project.stack.map((tech) => (
                <li key={tech} className={styles.chip}>
                  {tech}
                </li>
              ))}
            </ul>
            {arch.nodes.some((n) => n.live) && (
              <p className={`u-mono ${styles.simNote}`}>Readouts in the boxes are simulated</p>
            )}
            <ul className={styles.legend} aria-label="Node kinds">
              {KINDS.map((kind) => (
                <li key={kind} className={styles.legendItem} data-kind={kind}>
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  <span className="u-mono">{kind}</span>
                </li>
              ))}
            </ul>
          </div>
        </footer>
      </div>

      {phone && inspector}
    </div>
  );
}
