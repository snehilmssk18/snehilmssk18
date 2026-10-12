# Cryo Archive — portfolio

Immersive software-engineer portfolio in the Igloo.inc / Hatom.com vein. Next.js 15
(App Router), React 19.2, React Three Fiber 9, GSAP 3 + ScrollTrigger + SplitText,
Lenis. One persistent WebGL canvas with three DOM chapters scrolling over it:
intro → experience → projects (components keep their old world names: Hero,
Thaw, Archive), then the socials stage, which carries the email too. The
Contact chapter (Surface) and the Stack chapter (Strata) were removed at the
owner's call (Oct 2026). Chapter space is driven by `chapters` in content.ts,
and the field's targets, its ART table and the camera's DOLLY each carry one
entry per chapter: keep them in step when adding or removing one.

All copy, projects, architecture graphs and links live in `src/config/content.ts`.
No component hardcodes content.

## Commands

- `npm run dev` — dev server on :3000
- `npm run build` then `npm run start -- --port 3100` — production preview
  (`portfolio-prod` in `.claude/launch.json`). Verify visual work here, not in dev:
  dev HMR has dropped the whole CSS chunk mid-session before.
- `npm run typecheck`
- `npm install` fails with EACCES on `~/.npm` on this machine. Pass
  `--cache <scratch dir>` instead of fixing permissions.
- React is pinned `~19.2.0` (and its types): `@react-three/fiber` 9.7 requires
  `<19.3`. Don't bump React without checking R3F's peer range first.

## Which guidance wins

Several design skills are installed (`impeccable`, `design-taste-frontend`,
`frontend-design`) plus the official GSAP and R3F skills. Where their defaults
disagree with this project, **this file and the established codebase win**:

- **Styling is CSS Modules on the token layer in `globals.css`.** Not Tailwind.
- **Motion is GSAP via `useGSAP`.** Not Motion/framer-motion, not `useMotionValue`.
- **Type is Sora (sans) + JetBrains Mono (data only)**, self-hosted with
  `next/font/google` in `layout.tsx` and exposed through `--font-sans` /
  `--font-mono`. Owner's call (Oct 2026), replacing the earlier system stack:
  "techy and soft". Don't add other faces. One exception, also the owner's
  call: Caveat (`--font-hand`) for the hero's handwritten "These days"
  label, and nothing else.
- **The world is a pale, lit fog chamber (owner's call, Oct 2026)**: igloo.inc's
  aura mixed with the crystal archive. Slate ink on fog, bead-built solids, frosted
  ice glass. Not dark mode. Frost panels are a deliberate material, not decoration.
  The visual direction contract lives in `.impeccable/surfaces/`; product truth in
  `PRODUCT.md`.
- **The owner has macOS Reduce Motion on.** The bottom-left "Motion" toggle lets
  any visitor choose full or reduced motion, overriding the OS (lib/motionPref.ts:
  an inline <head> script patches `matchMedia` and sets html[data-motion] before
  hydration; CSS reduced-motion rules are guarded by data-motion). To test motion
  in a browser, use that toggle (it reloads) or an init-script override matching
  on `no-preference` — "prefers-reduced-motion" itself contains "reduce". The
  patch swaps only the motion feature, so a compound query such as
  `(min-width: 900px) and (prefers-reduced-motion: no-preference)` still
  answers its width part truthfully (it used to answer the whole query by the
  motion choice alone, which held the Experience chapter on phones).
- **Sound** is synthesised Web Audio (lib/sound.ts): drone + gust-driven air and
  ice glints, modelled on measured spectra of the igloo.inc reference, not
  sampled. Off until the visitor turns it on; resumes on first gesture next visit.

Use the GSAP and R3F skills for API correctness — they are the authority on those
libraries. Use Context7 for anything version-specific (Three.js breaks APIs between
releases).

## Design system — non-negotiable

- Every colour, space, radius, duration and easing is a token on `:root`. No literals.
- Hard 8px spacing grid (`--s-1` … `--s-32`). `--s-opt` (4px) is for optical
  nudges only, never layout.
- Animate `transform` and `opacity` only. Declare `will-change` on anything GSAP moves.
- Import `gsap`, `ScrollTrigger`, `SplitText`, `useGSAP` from `@/lib/gsap`, never
  from `gsap` directly — that module owns plugin registration.

## Architecture invariants

These each cost a debugging session to learn. Keep them.

**Per-frame state lives outside React.** Scroll, pointer and hover values go in
the mutable singletons `scrollState` (`lib/scrollState.ts`) and `archiveState`
(`lib/archiveState.ts`), written by ScrollTrigger and read in `useFrame`. Never
`useState` for anything that changes per frame. React state is for things that
change a handful of times (active chapter, open dossier via `useDossier()`).

**Formations follow chapter space, not page progress.** Sections have very
different heights (the archive is 230svh), so the particle field and camera read
`scrollState.chapterSmooth` — measured against section centres in `SmoothScroll.tsx`
— where 2.0 means chapter 2 is centred. Raw `progress` only drives the atmosphere.

**Experience is a held signal path.** On every screen at least 900px wide,
reduced motion included (owner's call: the held view is wanted on the owner's
Mac, which has Reduce Motion on; everything in it is scroll-driven, and under
reduced motion its text fades without sliding), Thaw sets
`data-layout="pinned"` on its section (520svh, Chapter's shell sticky; the
snap goes to the NEAREST station, `directional: false, inertia: false`: GSAP's
default directional, velocity-projected snap sent a reader on to the next
station on the slightest nudge, owner: "scrolls over too fast") and its
ScrollTrigger writes `experienceState.progress`; SmoothScroll treats the
section (data-span="whole", set in BOTH layouts) as "on" for its whole length,
so `chapterT` sits flat at 1 there, and the field walks its own chain instead.
The list layout (phones) drives
the same progress from the viewport centre passing each station's middle, so
each sculpture still sits beside its station; without that the list showed a
half-formed stream for every station. The chain: pipeline → book → vault → stream (which then flows on into the first crystal's engine) (`chainCoord` in lib/experienceState.ts, wide plateaus at the
station centres 0/0.42/0.84, which are also the ONLY snap points: the chapter
opens on Yield3 · Propellyr, its text already in place, owner's call: an
opening screen of just the stream was "not needed"; glyphs morph
straight into each other: a detour through the stream between stations read
as filler and took longer than the gap, owner's call). So the velocity
pass blends up to THREE targets (uWeights/uKinds; kind 1 is the procedural
stream, 2–4 the glyphs), and the render pass reads the same slot uniforms by
reference. The glyphs (gpgpu/careerGlyphs.ts) are surface-sampled 3D sculptures
with a second texture per glyph (tag, param, octahedral normal) so beads are
lit as solids and their parts animate on the GPU (the order book's sizes churn
and its best levels trade away and refill; the vault door swings with the
vault's presence); poses are mat3 uniforms that also place the DOM labels and
the book's price column. Each glyph answers the cursor (`uHover`, the cursor
on the field's local z=0 plane): light gathers under it, the pipeline's pulses
run faster, the book row under it lights and swells, the vault door swings
wider and its wheel spins up. Their clocks (uBook, uFlow, uPay, the wheel) are
integrated so quickening never jumps them, and under reduced motion they run
at half speed rather than freezing (ambient, not travel; the owner's Mac has
reduce on). Flint's glyph was a depth-over-time terrain first; the owner said
it did not read as an order book, so it is a literal ladder with prices now. Between career glyphs the
morph is quick (owner's call: "converted a bit faster"): `experienceState.smooth`
follows at rate 6, and while a glyph is on (`uQuick`) beads get a stiffer spring
and a narrow, fast arrival spread, so the next sculpture forms in well under a
second instead of trailing stragglers. Lessons: anything a glyph or the stream does must be
slow, because beads spring after moving targets with per-bead eagerness and a
fast target smears a fine strand into a sheet (drawn shapes also get a stiffer
spring and calmer turbulence); anything that must move FAST is applied at draw
time instead (the vault wheel turns in POINTS_VERTEX, `spinWheel`, over a still
simulated wheel: turning its targets smeared the spokes into a disc); the pointer well lives in the field's LOCAL
space (`worldToLocal`), or it sits 2.75 units from the cursor; and a staggered
`fromTo` inside a timeline only renders its first element's start immediately,
so set start states explicitly. Never credit one employer's work to another:
a station spanning two tags each fact with its company. The timeline under the
stations is an energised filament (owner's call): the track is the dim
strand, the lit part an SVG (blurred glow, gradient stroke, white core)
revealed by two opposing xPercent translates, and a pulse (core, breathing
halo, aura, trail) rides the same scrubbed tween; Thaw's `place()` reads
`tl.progress()` to swell the aura near a milestone. Keep `x: 0` pinned in
those fromTos: under reduced motion the setup runs twice and the second
read the first's transform back in as a stray px offset.

**The hero's "these days": the sphere becomes each thing in turn** (owner's
calls, Oct 2026: the hero was "too minimalist"; SVG line figures were off-theme;
small glass shards orbiting the sphere "don't look clean", and a list of
every item was "not a pleasing design": one item at a time, glyph to glyph).
After the preloader (`heroState.intro`) the field's chapter-0 slot leaves the
sphere for six bead sculptures (`gpgpu/heroGlyphs.ts`: open book on a
reading stand, agent graph, load balancer over a sharded cluster, three AWS
zones replicating, latency histogram whose tail is cut, footprint candle;
the lines were chosen for what an engineering hiring manager looks for,
owner's call; each must stay true of the owner's current work),
slot kinds 6..11, posed by `uHeroPose[6]`. The simulation springs beads to
the STILL sculpture; every moving part (pages, gears, bars, the fan, packets)
is applied at draw time in POINTS_VERTEX (`heroPos`/`heroMove`, an integrated
`uHeroClock`), like the vault wheel. Several paths in one glyph pack into one
param ((i + along) / n, `heroPath`). A change of item waits for the morph
under way to land (`HERO_MORPH`), so at most two hero glyphs are in play, and
leaving the hero the third slot is the Experience chain's first glyph.
Glyph to glyph converts directly (owner's call: each change "magnified and
bounced back"): every hero cloud is stored in Hilbert order over the picture
plane, so bead i sits in the same region of every glyph and only moves to
the matching part of the next (random order dissolved into a cloud between
the two), and while a change runs `hero.calm` damps the springs past
critical (stiffer too, scaled by dt) and turns off the speed swell/frost
(`uSwell`): loose springs overshot and sprang back, and fast beads swelled.
`NowLine` (DOM) is one line under "These days", words leaving through the
top of a mask as the next rise, plus six hairline ticks (real buttons) that
fill as each turn runs; it owns the timer and writes `heroState.active`.
Hovering the line, a tick or the sculpture (`heroState.glyphHover`, from the
field's cursor test) holds it. The motto sits apart, bottom right on the
floor under the sculpture (owner's call).

**The canvas never unmounts** and has `pointer-events: none`. Interaction belongs to
DOM elements: the archive shards are driven by real `<button>` slots, not raycasting.

**The one second canvas is `StageCanvas`** (the socials stage: a GPU-simulated
bead volume on a pedestal, modelled frame-by-frame on igloo.inc's social marks).
Beads have velocity and a soft spring home; the cursor is a gust along its own
velocity; per-bead heat (velocity.w) loosens, swirls and whitens beads and cools
from the base up; switching mark kicks heat so the old shape smokes apart. The
turn rate varies (slow front-on), so the yaw is integrated. It is a separate room with its own fixed camera, so it must not
inherit the background canvas's dolly and art direction. It renders only while on
screen.

**The stage's world is a pre-rendered plate, not live 3D.** `art/scripts/stage_world.py`
builds each social's world in Blender (Cycles; CC0 Poly Haven sky and snow in the
git-ignored `art/src/`) from the stage's exact camera, and publishes
`public/stage/<glyph>.webp`. `Backdrop` draws it on a plane locked to the camera
at the same vertical fov, so the rendered ice plinth registers with the live mark
at any aspect. The plate is drawn in the OPAQUE pass (custom premultiplied
blending, renderOrder first): as a transparent object three would draw it after,
and over, the beads. Moving the mark's layout means re-rendering (PEDESTAL_TOP). The podium
breathes (owner's call, "so the background seems a living thing"): it is part
of the plate, so the plate shader lifts a soft-edged patch around it
(`podium()` in PLATE_FRAGMENT, `uLift`, a few pixels on a ~6.5 s breath) while
walls, posts and sky stay still; re-rendering the plate means re-checking that
patch still frames the podium.

**Project crystals with `core.plate` are path traced, not shaded live.**
`art/scripts/crystal_core.py` builds the object frozen in a column of ice in
Cycles and renders one full turn end over end (`--frames 144`, 2.5° apart; the
render skips frames already on disk, so doubling the count only renders the
in-betweens once the old frames are renamed to the even slots); `--pack` writes
each frame as a straight-alpha WebP in `public/crystals/<core>/fNNN.webp` (a
stacked colour-over-alpha H.264 only with `--video`, for the old sway path),
plus a straight-alpha `.webp`
poster and a `.json` with the Blender camera, each frame's pivot matrix and the
ice block's evenly re-triangulated surface (the hover mesh covers the whole
crystal, not just the core: owner's call). The crystal follows the owner's
igloo.inc reference (Oct 2026): a column of clear slate blue-grey ice (a tint,
not fog: a dense volume blurred the core to mush; the pale backdrop card is dim
and grey, or the block went sky blue), big flat facets, faint hairline ribbing
along its length in patches on the flanks only (owner's call: on the front it
streaked the window onto the core), and both ends knapped: every break is a planar cut (a
box subtracted at a random tilt), so fractures are flat facets meeting at sharp
edges. Displacing a fine remesh with noise read as foam, and small round
cutters as dimples. Cuts are applied one at a time and any that removes an
implausible amount is undone (all at once, one bad intersection wiped out the
block). Grit and ribbing are shader bump, never geometry. Long side breaks stay
left and right: the face towards the camera is a clear window onto the core. `IceCrystal` plays it on a camera-facing
plate (premultiplied blending, linearised in the shader) and draws the hover
mesh by pushing the envelope through that camera and the pose of the frame on
screen (requestVideoFrameCallback), so it registers with the picture. The
gallery sizes the plate from the slot's pixel height. The look is a product
shot: a near-black studio world with gradient softbox cards (invisible to the
camera) and a pale backdrop straight behind; a smooth grey world reads dull.
Shadow rays pass through the ice so lights reach the core directly. Render on
the Metal GPU only and untiled: CPU+GPU, or 512 px tiles, split the frame into
slices that come out a shade apart, and the seams read as level lines across
the ice. The V8 is modelled in the script (`core_v8_built`); a Sketchfab glTF
dropped at `art/src/v8/scene.gltf` takes over if present. A world's Generated
coordinate is -1..1, not 0..1. The build shrinks each core until no sampled
vertex is outside the ice (`CORE OUTSIDE ICE: 0/…` in the log); metal or a
hose breaking the surface is the first thing that reads as fake. On the page
the gallery renders in `IceOverlay`, after the composer, so bloom on the pale
page cannot haze the renders; and Archive thins the fixed legibility `Scrim`
(`--scrim`) while the gallery is up. That scrim veiled the left crystal at
60–82% and was the real reason the first one looked washed out: when a
finished render looks flat on the page, measure what is drawn over it before
retuning the render.

**The background canvas pauses while the stage covers it.** The plate is opaque,
so at `scrollState.stage >= 0.995` `PauseUnderStage` (Scene.tsx) sets R3F's
frameloop to `never`, watched from GSAP's ticker (R3F's own loop is off then).
Rendering both full-screen canvases dropped frames there, which is what made the
cursor lag. The stage canvas is capped at 1.5× DPR for the same reason. Don't add more canvases
without the same justification.
An open dossier covers it too: once its fog has settled (`SETTLE_MS`) it sets
`archiveState.covered` and `PauseWhenCovered` stops the loop until close
starts, so the crystal still glides home during the exit.

**The dossier is a room, not a card** (owner's call, Oct 2026). A project's
architecture opens over the whole page (`components/dom/dossier/`): a heavy
blur veil cleared towards the centre where the crystal glows through, with
header, diagram and reading band standing in the fog; no panel. It is
lazy-loaded (`DossierHost`; Archive's slots start the import on hover or
focus) and stays mounted once opened so it can play its own exit. It locks
Lenis (`setScrollLocked`), not just `overflow`. `layout.ts` turns the
lane/row grid into geometry two ways, both drawn whole and scaled to fit:
across (desktop) and bands (phones: the diagram on its side, lanes as bands
down the screen, so it fits one portrait screen; owner's call, "visible in
a single view"). Phones pinch-zoom it (usePinchZoom: two fingers zoom and
pan, one pans once zoomed, double tap zooms, "Fit" resets; touch-action is
pan-y at rest so a swipe still scrolls to the band, none when zoomed; a
drag never counts as a tap) and have NO walkthrough. The phone cell gets an
explicit height from the diagram's ratio: with aspect-ratio the room's grid
sized the row first and the zoom bar landed on the diagram. Hover (pointer or keyboard focus) traces a node's chain
(graph.ts: forward edges only, two tiers; walking through a feedback edge
lit the whole loop) and fogs the rest; tracing dims an INNER group, because
GSAP leaves inline opacity on the animated one. Click, tap or Enter pins;
the first Escape or fog click lets go of a pin, the next closes. Tap focus
is ignored (`:focus-visible` only) or it held the phone sheet open. Packet
beads (usePackets) ride path lookup tables built once; speed is integrated
and follows the trace through a ref. The inspector card is opaque
(`--c-frost-card`). Hover motion is soft, not snappy (owner's call):
every trace fade, highlight and card move uses `--d-hover` / `--e-soft`;
a traced edge cross-fades its own highlight stroke (`.edgeLit`) because
stroke colour and width changes snapped; leaving a node waits
`HOVER_RELEASE_MS` so gliding to a neighbour hands the trace over instead
of flashing the whole diagram back to rest; bead speed eases at 2.4/s. Live readouts (dossier/live, `live` on a node in
content.ts) are driven by packet ARRIVALS, not clocks: usePackets reports
each bead reaching the end of its edge, and useLive hands it to the target
node's widget (which changes the shared toy market: the book applies an
update, the quote re-prices, a fill moves the position) and to the
source's. So a number only moves when something visibly reached it. A
project with any readout gets taller boxes throughout (layout.ts `live`
spec); the band says the readouts are simulated. Node flashes on arrival
are faint and short (arrivals are frequent; a long flash outlined every
box). The walkthrough (walkthrough.ts, `walkthrough` in content.ts) is one
GSAP timeline: camera = a transform on the diagram's `[data-camera]` group
(desktop only; reduced motion cuts through a fade),
tagged beads tween along each flow edge, and the step index is DERIVED from
the playhead so scrubbing back lands on the right caption. It autoplays on
the first open of each project per visit (owner's call) and hands over to
explore on Escape, a click, Skip, the end, or a hover, but only a hover
after REAL pointer movement since it started: Chrome fires synthetic
enters when the zoom slides a node under a resting cursor, and the diagram
appears under the cursor that clicked the crystal. The room, not Close,
takes focus on open, so Space pauses instead of closing. The caption holds
five lines of height for every step, or the band resized the diagram each
step. Dossier mounts already open (lazy host), so its prev-open state
starts at null or the first open never registers (no entrance, no
autoplay). Layout: an edge to a lane on the left leaves from the source's
left side; a same-lane edge with a node between brackets out to the right.
The plan for the live system and walkthrough is
`docs/plans/architecture-dossier.md`.

**Stage scroll triggers anchor to the pin, not to elements below it.** Anything
after the pinned stage is measured from `walk.scrollTrigger.end`; a trigger on the
footer can resolve before the pin spacer exists and fire while the stage is still on
screen.

**Rotation with a variable rate must be integrated.** `angle += rate * dt`, never
`angle = elapsed * rate` — changing the rate teleports the angle.

**Shards sit behind their DOM slots by measurement, never by layout maths.**
`Archive` registers its slot buttons in `archiveState.slots`; `CrystalGallery` casts
a ray from the live camera through each slot's on-screen centre onto z = 0 every
frame. Projects is a vertical stack of full-height stages, one per project (owner's
call, after igloo.inc's portfolio): the crystal is centred in its stage and rises
through the screen as you scroll and turns over end over end as it goes, a
full turn from entering to leaving (owner's call, from an igloo.inc screen
recording): rocky top towards you as it rises in, face-on at the centre, base
towards you as it leaves over the top edge, before the next turns up from below.
The frame is picked from the slot's screen position (`TURN_SPAN`), followed on
a critically damped spring (`TURN_SMOOTH`): a plain ease starts at full speed
and read as a jolt per wheel notch (owner: "more smoothness and seamless
flowing rotation"). Frames are fetched once the crystal nears the screen and only those
around the current angle are decoded (ImageBitmaps, `FRAME_KEEP`), so a frame
change is a texture swap. The nearest frame is shown alone: crossfading two
poses a few degrees apart doubled every edge and read as blur while it turned
(owner, Oct 2026); at 144 frames a step every ~11 px of scroll reads as
smooth. One texture upload per frame change (both samplers read it); far off
screen (`TURN_RELEASE`) the decoded frames are freed.
Frames are rendered at full size (1024x1280) so retina screens don't enlarge
them; the 0.8-scale renders looked soft. Seeking a video per scroll step waited on the
decoder every time and the turn lagged behind the scroll (owner: "laggy"). It
runs under reduced motion too, since it only follows the reader's scroll. Labels sit around it (title upper left with a leader that drops into
the ice, readout right, call to action lower right, both inset clear of the rail).
On the way in, the vault turns back into the stream at the end of Experience,
and the stream flows on into the first crystal's engine (owner's calls, in
order: "integrate into the engine"; "no stream, just suck in"; a ball gathered
at screen centre and drained into the ice "looked very weird"; the vault
breaking up straight into the engine was not it either: "the vault particles
changing to stream and then getting absorbed and sucked inside the engine in a
flowing stream way"). Chapter 2's target is the SINK (kind 5), from
`archiveState.sink` (the first crystal's world position and plate size,
published by the gallery each frame). At `uPour` 0 it IS the stream, so the
hand-over moves no bead. As `uPour` rises the bundle slides along itself like a
belt; past its pinched left end each bead follows one cubic curve that bends
down and enters the engine from above as a fine thread (any real width packed
65k beads into a solid rope), and beads that reach the engine are absorbed by
density in POINTS_VERTEX, and STAY absorbed: velocity.w is a sticky flag set
when a bead reaches the engine, which then pins it on the engine and hides
it until its place on the belt no longer ends there or the sink lets it go.
Hiding by distance alone let scrolling (the crystal rises, the springs lag)
drop absorbed beads out below the ice as a hanging strand. The slot weight is keyed to the crystal's own
screen position, not chapter space, or most of it happened below the fold. The
pour itself is not scrubbed (owner's call: past a point it should be sucked in
on its own): it arms once the ice's top edge is over the bottom of the screen
(`POUR_ARM`), plays by time (`POUR_SECONDS`, accelerating), and plays back out
only once the crystal has sunk well below that point (`POUR_DISARM`), so it
never flickers at the line. Scrolling back up past that line the field
REGATHERS at once (`uRegather`: one frame lands every bead on its target, the
next stops it, `returning` keeps the slot off the sink, the field fades back
in by density): playing the pour back out and letting absorbed beads find
their way back from an engine below the screen left the Experience sculpture
empty for seconds (owner: "I only see them afterwards"). The field stays where the stream stood and only its sway stops (the
sink is computed in the field's own space; a turning field swung it off the
engine). Projects is now the last chapter, so the field stays poured into
the engine to the end of the page (the beads stay absorbed; the socials stage
and footer show no field). If a chapter is ever added after it again, the
sink is let go bead by bead (`uTake`, index >= 2), nearest the engine
first: a part-way blend there held every bead halfway, in one lump. Phones get the
crystals too (owner's call, the cards are gone): the stage keeps its height,
the plate is held to the slot's width as well (renders are 0.8 wide), and the
labels move above and below the crystal. Where the crystal is not drawn (a
failed render) the old lattice and the ×0.1 step-back stand. `Chapter hold` is no longer used here.

**The hover mesh is a ship's wake.** Owner's calls, in order: no glow at
rest, no disc "punched" along the path, no stacked radiating rings, small
movements count (a distance threshold read as a dead zone), "like a ship moving
through water: the water beside it moves sideways and flows far beyond", and
seamless, never pulsing ripple by ripple. So it is one continuous shape, not a
train of ripples: the live pointer plus up to 39 points of its recent path
(one per WAKE_LIFE/39 while it moves), newest first in `uWake`. Each point is
pushed out to both sides of its heading (and a touch astern) by its age, and
each arm is the chain of segments through those points, combined with max, not
sum, so joints never brighten. The tip is the live pointer every frame;
brightness is the square root of smoothed speed, so a nudge shows and the wake
settles at rest. A pause (or a jump in and out of the crystal) breaks the chain
instead of joining across it. Keep the heading as a raw fading sum of steps,
normalised only on read: normalising the sum each frame let new steps barely
turn it, and one arm hugged the path. `sound.sparkle()` chimes as a wake starts
and at most every 0.4 s while it runs (E-major pentatonic bell partials,
panned), silent unless Sound is on.

**Text on the left, the bead field on the right.** Chapter headings are real h2s
with the caption beneath them (no numbered eyebrow labels, no numbers in nav or
rail — owner's call); every `ART` formation sits right of the reading column.
A right-aligned caption or a centred formation lands text on beads. Phones are
the exception (owner's call): on a portrait screen the field stands in the
middle (`artOffsetX` 0), pushed back into the fog and thinned, since text
spans the full width there anyway.

**HUD lives in the gutters.** Progress rail right, Sound/Motion icon buttons left
(top bar on phones). Anything fixed over the content column covers text in every
chapter.

**Every section boundary must dissolve.** The stage plate feathers its leading
edge while the section moves in or out, the mark arrives/leaves by bead density
with `scrollState.stage`, the selector veil fades out (`--veil`), and the field
returns thinned for the footer (`scrollState.outro`). A full-width hairline or a
clipped gradient at a hand-off reads as a hard cut.

**Displace shard vertices radially, never along the facet normal.**
`PolyhedronGeometry` is non-indexed: a corner exists once per face with a different
normal per copy, so normal displacement tears the mesh open. Same reason the base
displacement is keyed on position, not vertex index.

**Depth order is load-bearing.** Particles are opaque lit beads in the opaque pass
(`depthWrite: true`), so three draws them before any transparent object and the glass
composites over correctly sorted beads. Shards: back faces 0 (no depth write) → core
1 → front faces 2 → network 3–4 (depth test off, normal blending). Nothing on this
page may use additive blending: additive light vanishes against fog.

**Beads fade by density, not alpha.** Field "opacity" discards whole beads by seed;
stage beads dither out whole. Translucent beads read as smudges on a pale ground.

**Global utility classes inside CSS Modules need `:global(...)`.** A bare `.u-mono`
in a module is renamed and silently never matches.

**A CSS Module class that only JS uses must still be declared in the CSS.**
An undeclared `styles.foo` is `undefined`: the element gets the literal class
"undefined" and `querySelector('.undefined')` matches the first such element,
so two hooks silently resolve to the same node (an old flip-card component's halves did).

**`<shaderMaterial uniforms={…}>` copies the uniforms.** Mutating the memo'd
object afterwards updates a dead copy. Write per-frame values through
`materialRef.current.uniforms` (Atmosphere was frozen for months this way), or
build the material with `new THREE.ShaderMaterial` and hold that instance.

**No shader may output NaN: bloom turns one NaN pixel into a black block.**
The mipmap blur carries it down to the coarsest levels and upsamples it over
a third of the screen (seen as sporadic black flicker). On Macs `pow()` of a
negative base is NaN, so clamp every `pow` base (`1.0 - NdotV` can be a hair
below zero), never `normalize` a vector that can be zero, keep final colours
`>= 0`, and keep the `isnan`/`isinf` reset in every GPGPU pass. To catch it,
read the default framebuffer in a microtask after each frame's draw and count
near-black samples.

**Reveal tweens use `fromTo` with every property pinned, including `y`.** A plain
`from` takes whatever the element shows when it is built as its resting state.
It re-read a stale pixel offset and left the hero headline parked under its
mask; and with reduced motion the reveal setup ran twice, so the second build
read the first one's hidden start as "rest" and every chapter heading stayed
invisible (Oct 2026).

**`useGSAP` scopes selector strings to its `scope`.** Elements outside the scope
(e.g. a section from the rail) must be resolved with `getElementById` first, or the
trigger silently matches nothing.

**ScrollTrigger `onUpdate` only fires while active.** Anything it writes must be
reset in `onLeave` / `onLeaveBack`, or the last value sticks.

**SVG gradient strokes use `gradientUnits="userSpaceOnUse"`.** The default bounding
box is zero-width on vertical lines and the stroke paints nothing.

**`mergeGeometries` needs consistent indexing.** Box, Cylinder and Tube are indexed;
Icosahedron isn't. Flatten with `toNonIndexed()` before merging (see `CrystalCore`).

## Verifying visual work

The built-in browser pane suspends `requestAnimationFrame` when hidden: the
simulation freezes, the preloader never finishes, and screenshots come back black.
If `document.visibilityState` is `"hidden"`, the capture is stale, not the app.
Reopen the pane with `preview_start` before judging anything visual.
