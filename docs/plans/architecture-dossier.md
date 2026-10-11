# Architecture dossier: full-page, live, with a walkthrough

Branch: `feature/architecture-dossier` (off `main`). Status: phases 1–5 built (shell, explorable diagram, live readouts and walkthroughs for all three projects), uncommitted.

## What changes for the visitor

Today: click a crystal, a white card opens over a blurred page with a static
diagram; edges draw in, a dash loops on each edge, nothing answers the cursor.

After:

1. Click a crystal. It glides to the centre (as now), the whole page fogs over
   with a heavy blur, and the crystal stays behind as a soft cold glow. No card,
   no border: the dossier is a room, not a panel.
2. The diagram assembles on the full page: lane rules draw down, nodes condense
   out of the fog, edges stroke in, then bead packets start flowing. Each node
   has a small live readout running inside it (the order book ticks, the GPT
   node streams tokens, the canvas node draws a stroke).
3. **Walkthrough.** On first open it plays like a motion-graphics explainer
   (~40 s): the view pushes in on the entry node, one tagged bead (a market
   tick / a prompt / a stroke) travels the system step by step, a caption
   explains each stop, the view follows it. Play / pause / scrubber with step
   ticks, like a video player.
4. **Hand-off.** When it ends, or the moment you hover, click or scrub, the view
   eases back out to the whole system and it becomes an explorable diagram:
   - hover a node: its upstream and downstream light up, everything else fogs
     back, packets on the traced path speed up, an inspector card opens beside
     the node (what it does, one fact, its live readout larger);
   - hover an edge: the packet on it slows and shows a sample payload, e.g.
     `{ px: 101.24, sz: 3, side: bid }`;
   - keyboard: nodes are focusable, focus = hover, Enter pins the inspector.
5. Close (Esc, ✕, or a click on the fog): the diagram dissolves, the fog thins, the
   crystal returns to its slot.

## Layout (desktop, 1440 × 900)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ARCHIVE_CO_01                                               Close ✕ (Esc)│
│ Market Making Engine     Systems Engineer · 2026                         │
│                                                                          │
│   INGEST          BOOK            STRATEGY          EXECUTION            │
│  ┌──────────┐   ┌──────────┐    ┌──────────┐      ┌──────────┐           │
│  │Venue Feed│──▶│Feed Hndlr│───▶│Signal Eng│─────▶│Quote Eng │           │
│  │ ·:·:··:· │   │ ▮▮▯▮▯▮▮  │    │ ~╱╲~╱~   │      │ 101.23/25│           │
│  └──────────┘   └──────────┘    └──────────┘      └──────────┘           │
│                      │  apply    ┌──────────┐      ┌──────────┐          │
│                      ▼           │Spread Mdl│      │Order Gtwy│          │
│  ┌──────────┐   ┌──────────┐     └──────────┘      └──────────┘          │
│  │REST Snap │──▶│L2 Book   │     ┌──────────┐      ┌──────────┐          │
│  │          │   │ ═══|═══  │     │Inv Risk  │◀──┐  │Position  │          │
│  └──────────┘   └──────────┘     └──────────┘   └──└──────────┘ exposure │
│                                                                          │
│ ── caption ───────────────────────────────  ▶ ━━━●━━━━━━━━  03 / 07  0:14│
│ Strategy reads a consistent snapshot of the book without locking the     │
│ writer.                                       Rust · Tokio · …   legend  │
└──────────────────────────────────────────────────────────────────────────┘
```

- Header top left (codename, title, role · year), Close top right. Blurb moves
  into the first walkthrough caption and the idle reading strip, so the
  diagram gets the height.
- Diagram centred, up to ~1320 px wide, scaled to fit the height between
  header and bottom band (`preserveAspectRatio` meet), never scrolls on desktop.
- Bottom band: the reading strip on the left (walkthrough caption while
  playing; the project blurb and the two notes when idle), transport on the
  right, stack chips and legend beneath in small mono.
- Nodes grow from 74 to ~96 view units to carry a live readout strip.

### Phones (< 900 px)

- Lanes transpose: lanes become rows stacked top to bottom, so the diagram
  reads vertically and needs no sideways scroll (the layout function already
  owns all coordinates; it gains a `vertical` flag).
- The page scrolls inside the dossier; the walkthrough "camera" becomes a
  scroll-follow of the active node.
- Tap a node opens the inspector as a bottom sheet; tap outside closes it.

## The look

- Backdrop: the existing fog tint over a much heavier blur (~40 px), with a
  radial clearing at centre so the crystal reads as a glow under the diagram,
  and a vignette towards the edges. All values as tokens on `:root`.
- Nodes: frosted ice slabs (fog-hi fill at high opacity, hairline, inner top
  highlight, kind accent bar as now). Legible first: no translucency under
  text.
- Edges: hairline paths as now; the looping dash is replaced by **beads**
  (small solid slate circles, lit white on top like the field's beads) that
  travel the path. Feedback routes stay dashed.
- Trace state: non-traced nodes and edges drop to ~25% opacity; traced edges
  gain a glacial-ink stroke; packets on them run 2×.
- Inspector: small frost-glass card beside the node (flips side near edges)
  with a leader to the node, consistent with the projects chapter labels.
- No additive blending, no glows (pale ground; CLAUDE.md).

## Live readouts (inside nodes)

A small vocabulary of generic widgets, assigned per node in `content.ts`,
so the other two projects reuse them:

| kind | reads as | first used on |
|---|---|---|
| `ticks` | dots streaming in at an uneven rate | Venue Feed, Tick Scheduler |
| `bytes` | cells filling then flushing | Feed Handler, Delta Serializer |
| `ladder` | bid/ask bars churning around a spread | L2 Order Book |
| `spark` | a short line walking | Signal Engine, Market Data |
| `band` | two lines breathing apart and together | Spread Model |
| `gauge` | a needle between two hard limits | Inventory Risk |
| `quote` | a bid/ask price pair re-quoting | Quote Engine |
| `acks` | outgoing marks answered by returning ones | Order Gateway, WS Gateway |
| `counter` | a tabular running number | Position Store, Stroke State |
| `tokens` | text streaming in, caret | GPT-3.5, Streamlit UI |
| `bars` | allocation weights settling | Allocation Report, CAPM |
| `curve` | a frontier with a dot sliding on it | Efficient Frontier |
| `stroke` | a squiggle drawing and fading | React Canvas, Local Echo |
| `fan` | one dot splitting to many | Broadcast Fanout |

Widgets are illustrative motion, not real data, and never show a number that
could read as a performance claim (prices are fake and obviously so).

They are driven imperatively: one GSAP-ticker callback per open dossier
updates SVG attributes through refs. No React state per frame (CLAUDE.md
invariant). Readouts react to the event bus below, so when a packet arrives at
the book, the ladder visibly updates.

## How it runs: one event bus, two modes

A tiny scheduler emits system events along edges ("tick arrives at handler",
"quote placed", "fill"). A packet bead travels the edge for each event; on
arrival the target node pulses and its readout reacts.

- **Ambient mode** (default after hand-off): the scheduler loops a slow,
  slightly random version of the main flow, so the system idles alive.
- **Walkthrough mode**: a GSAP timeline built from the project's script drives
  the same scheduler deterministically, plus the camera and captions. Because
  it is a timeline, play / pause / scrub / step are free and exact.

Packets move by precomputed path lookup tables (64 samples per edge from
`getPointAtLength`, built once on open), so per frame it is interpolation only.

The camera is a transform on the diagram's root `<g>` (GSAP tweens
translate/scale), framing the bounding box of the step's focus nodes. Text
stays sharp because it is SVG. Under reduced motion the camera crossfades
between framings instead of gliding (no vestibular pan/zoom); readouts and
packets run at half speed, as the Experience sculptures do.

## Content model (`src/config/content.ts`)

All new copy lives here. Additions, all optional so nothing breaks while the
other two projects are filled in:

```ts
type LiveKind = 'ticks' | 'bytes' | 'ladder' | 'spark' | 'band' | 'gauge'
  | 'quote' | 'acks' | 'counter' | 'tokens' | 'bars' | 'curve' | 'stroke' | 'fan';

type ArchNode = { …existing, live?: LiveKind; detail?: string };
type ArchEdge = { …existing, payload?: string };

type WalkStep = {
  focus: string[];              // node ids the camera frames
  flow?: [string, string][];    // edges the tagged bead travels in this step
  caption: string;
  payload?: string;             // what the tagged bead is carrying
};

type Architecture = { …existing, walkthrough?: WalkStep[] };
```

**Copy rule: no new claims.** Captions and node details are drafted only from
what the project already says (blurb, node subs, edge labels, the two notes).
No new numbers, latencies or results. You review the text before it merges.

Draft walkthrough for the Market Making Engine (7 steps, ~40 s):

1. *Venue Feed → Feed Handler.* A level-2 update arrives on the venue's
   WebSocket stream. `payload: { px 101.24, sz 3, bid }`
2. *Feed Handler → L2 Order Book (apply).* Parsed without copying and applied
   to the book in place. If a sequence gap appears, a REST snapshot resyncs it.
3. *Order Book → Signal Engine, Spread Model.* Strategy reads a consistent
   snapshot of the book without locking the writer. Microprice and imbalance
   come out of it; the spread model adjusts width.
4. *Inventory Risk → Quote Engine (skew).* Current inventory skews the quote,
   inside hard limits.
5. *Quote Engine → Order Gateway (place / cancel).* A two-sided quote goes out;
   the gateway tracks acks and reconciles.
6. *Order Gateway → Position Store (fills).* Fills update position and
   exposure.
7. *Position Store → Inventory Risk (exposure, feedback).* Exposure feeds back
   as a skew term, so the engine leans against its own position instead of
   accumulating it. The quote loop never allocates.

## Performance

- **Lazy-loaded.** `Dossier` moves behind `next/dynamic`; Archive's slot
  buttons start the import on `pointerenter` / `focus`, so opening is instant
  and visitors who never open one never download it. Estimated 10–20 KB gz.
- **Background canvas paused while covered.** `PauseUnderStage` becomes
  `PauseWhenCovered`: the canvas also stops once the dossier's open
  transition and the crystal's glide to centre have settled (~1.4 s), and
  resumes the instant close starts. Under a 40 px blur nobody can see the
  freeze, and the heavy blur no longer re-filters a live WebGL frame every
  frame. Net: opening a project gets cheaper than it is today.
- **Scroll locked properly.** `lenis.stop()` on open, `start()` on close (only
  `overflow: hidden` today; Lenis can still move the page under it).
- Everything stops when the dossier closes or the tab is hidden. Transform
  and opacity only on HTML; SVG attribute writes limited to the packets,
  readouts and the camera group.
- Budget to verify: 60 fps on the MacBook while open, and the open transition
  without a dropped-frame spike, checked with a performance trace.

## Accessibility

- Real dialog: focus trap, focus returns to the crystal's slot button on close.
- Nodes are `<g role="button" tabindex="0">` with accessible names; the
  inspector is their description.
- Walkthrough captions are in an `aria-live="polite"` region; transport
  buttons are labelled; Space toggles play, ← / → step.
- Everything the animation shows is also readable as text (captions, details,
  notes), so nothing is motion-only.

## Code plan

New folder `src/components/dom/dossier/`, replacing `Dossier.tsx`:

| file | role |
|---|---|
| `Dossier.tsx` | shell: open / close, backdrop, header, bottom band, focus, lenis, pause flag |
| `Diagram.tsx` | the SVG: lanes, edges, nodes, hover trace, camera group |
| `layout.ts` | grid → coordinates (horizontal and transposed), edge paths, path LUTs |
| `graph.ts` | upstream / downstream sets for tracing |
| `bus.ts` | the event scheduler and packet pool (ambient + driven) |
| `walkthrough.ts` | builds the GSAP timeline from a script: camera, captions, bus events |
| `live/*.ts` | the readout widgets, one small imperative module each |
| `Transport.tsx` | play / pause / scrubber / step counter |
| `Inspector.tsx` | the hover card and the phone bottom sheet |
| `dossierState.ts` | per-frame mutable state (hovered node, playhead, mode) |
| `*.module.css` | split by component, all values on tokens |

Touched elsewhere: `content.ts` (types and data), `Experience.tsx` (dynamic
import), `Archive.tsx` (preload, return focus), `Scene.tsx` (pause when
covered), `archiveState.ts` (`covered` flag), `SmoothScroll.tsx` (export
stop / start), `globals.css` (dossier tokens), `CLAUDE.md` (new invariants).

## Phases, each one viewable

1. **Full-page shell.** New layout, heavier blur, glow clearing, lazy load,
   canvas pause, lenis lock, focus handling, phone transpose. The existing
   diagram, re-housed. *Check-in: you see the new page.*
2. **Explorable diagram.** Bead packets, hover trace, inspector, edge
   payloads, keyboard and tap.
3. **Live system.** Event bus, ambient mode, Market Making Engine readouts.
4. **Walkthrough.** Script, camera, captions, transport, hand-off, reduced
   motion. *Check-in: the Market Making Engine end to end.*
5. **The other two projects.** Readouts and scripts for AI Portfolio Manager
   and Realtime Scribl (copy for your review), phone pass, performance trace,
   finish review, `CLAUDE.md`.

Verification each phase on the production build (`portfolio-prod-stage`,
:3102): desktop 1440 × 900 and phone 390 × 844, console clean, and a
performance trace at phases 1 and 4.

## Decisions (owner, 10 Oct 2026)

1. The walkthrough autoplays the first time each project is opened in a
   visit; later opens start in explore mode with a Replay button. Any hover,
   click or scrub hands over.
2. The inspector sits beside the node on desktop; a bottom sheet on phones.
3. No URL change: Close, Esc and a click on the fog close it. (Back on phones
   is not wired.)
