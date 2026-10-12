'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

import {
  PLATE_VERTEX,
  PLATE_FRAGMENT,
  WIRE_VERTEX,
  WIRE_FRAGMENT,
  GLINT_VERTEX,
  GLINT_FRAGMENT,
} from './ice.glsl';
import { archiveState } from '@/lib/archiveState';
import { damp, scrollState, smoothstep } from '@/lib/scrollState';
import { sound } from '@/lib/sound';

/* ============================================================================
   ICE CRYSTAL

   A project frozen in a column of ice, path traced offline
   (art/scripts/crystal_core.py) as one full turn end over end, and shown
   here on a plate that faces the camera, at the frame of the turn its
   place on screen asks for. Real-time glass cannot refract, frost and trap air
   like Cycles can; what has to stay live does: on hover, the ice block's
   evenly triangulated surface is drawn around the pointer's path, projected
   through the exact Blender camera and the pivot matrix of the frame on
   screen, so the mesh sits on the rendered crystal frame for frame.

   Unit plate height: CrystalGallery scales the group so one unit is the
   plate's height on screen, measured from the slot.

   Loads in two steps. The poster (one still, straight alpha) is up almost at
   once; the video replaces it when it can show a frame. A turn render is
   stepped by scroll (frame by frame, seeked); an older sway render plays as
   a loop, held on its poster under reduced motion.
   ========================================================================= */

type Meta = {
  fps: number;
  frames: number;
  /** 'turn': frame i is i/frames of a full end-over-end turn, picked by
      scroll; 'pingpong': an older sway loop, played there and back. */
  loop?: 'turn' | 'pingpong';
  aspect: number;
  view: number[];
  proj: number[];
  camera: number[];
  poses: number[][];
  envelope: { positions: number[]; indices: number[] };
};

/* The wake (owner's calls: "like a ship moving through water", and seamless,
   never pulsing ripple by ripple). The shader draws one continuous V from
   the pointer's recent path: the live pointer first, then points laid down
   as it moves, newest first. Brightness follows the pointer's smoothed speed,
   so the wake swells with movement, however small, and settles at rest. */
const WAKE = 40; // uniform slots: the live pointer + the path behind it
const WAKE_LIFE = 1.4; // seconds a point of the path stays in the wake
const WAKE_GAP = WAKE_LIFE / (WAKE - 1); // never recycle a live point
const WAKE_STILL = 0.0015; // plate heights: less than this is not moving
const WAKE_FULL = 0.5; // plate heights per second for a full-strength wake
const WAKE_BREAK = 0.25; // seconds: a pause this long starts a new wake
const WAKE_CHIME = 0.4; // seconds between chimes while the wake runs

/* Transit: a crystal rolls a little and settles back as it rises through
   the screen, and fades into the fog at the top and bottom edges. */
const ROLL = 0.3; // radians at one screen-height from centre (sway renders)
/* A turning crystal (owner's call, after igloo.inc) turns over end over end
   as it crosses the fold, a full turn from coming in to going out: its
   rocky top towards you as it rises in from below, face-on at the centre,
   its base towards you as it leaves at the top. TURN_SPAN is how far from
   centre (in screen heights) half a turn takes. */
const TURN_SPAN = 0.9;
/* The turn follows the scroll on a critically damped spring, not a plain
   ease: an ease starts at full speed and reads as a jolt per wheel notch;
   a spring picks up and settles, so a flick reads as one flowing turn
   (owner: "more smoothness and seamless flowing rotation"). Seconds to
   catch up; short, or the crystal turns visibly behind its own rise. */
const TURN_SMOOTH = 0.16;
const TURN_RELEASE = 2.2; // screen heights away: let go of decoded frames
const TRANSIT_SCALE = 0.14;
const WIRE_COLOR = new THREE.Color('#f6f9fc');
const WIRE_HALO = new THREE.Color('#323b49'); // --c-ink-3

/** Row-major array (as Blender writes it) into a three Matrix4. */
function rowMajor(m: THREE.Matrix4, a: number[]) {
  // prettier-ignore
  m.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7],
        a[8], a[9], a[10], a[11], a[12], a[13], a[14], a[15]);
  return m;
}

/* --- A turn's frames ---------------------------------------------------
   Each frame of the turn is its own straight-alpha WebP (~40 KB). All are
   fetched once the crystal nears the screen, nearest the current angle
   first; only those around the current angle are decoded (ImageBitmaps),
   so changing frame is a texture swap, never a wait on a decoder. Seeking
   a video per scroll step waited on it every time, and the turn lagged
   behind the scroll. */
const FRAME_KEEP = 26; // decoded frames held at once
const FRAME_AHEAD = 8; // decoded either side of the current angle (2.5° each)

type FrameSet = {
  base: string;
  count: number;
  started: boolean;
  dead: boolean;
  at: number; // the frame on screen, fractional
  blobs: (Blob | undefined)[];
  bitmaps: Map<number, ImageBitmap>;
  pending: Set<number>;
  texA: THREE.Texture;
  texB: THREE.Texture;
};

function frameTexture() {
  const t = new THREE.Texture();
  t.colorSpace = THREE.NoColorSpace; // linearised in the shader
  t.flipY = false; // the bitmap is decoded flipped instead
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

function frameSet(base: string, count: number): FrameSet {
  return {
    base,
    count,
    started: false,
    dead: false,
    at: 0,
    blobs: new Array(count),
    bitmaps: new Map(),
    pending: new Set(),
    texA: frameTexture(),
    texB: frameTexture(),
  };
}

const ring = (set: FrameSet, a: number, b: number) => {
  const d = Math.abs(a - b) % set.count;
  return Math.min(d, set.count - d);
};

function loadFrames(set: FrameSet) {
  if (set.started) return;
  set.started = true;
  const order = Array.from({ length: set.count }, (_, i) => i).sort(
    (a, b) => ring(set, a, set.at) - ring(set, b, set.at),
  );
  let next = 0;
  const worker = async () => {
    while (!set.dead && next < order.length) {
      const i = order[next++];
      try {
        const res = await fetch(`${set.base}f${String(i).padStart(3, '0')}.webp`);
        if (res.ok) set.blobs[i] = await res.blob();
      } catch {
        /* a missing frame is skipped: its neighbours stand in */
      }
    }
  };
  for (let w = 0; w < 6; w++) void worker();
}

function decodeFrame(set: FrameSet, k: number) {
  const blob = set.blobs[k];
  if (!blob || set.bitmaps.has(k) || set.pending.has(k)) return;
  set.pending.add(k);
  createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })
    .then((bm) => {
      set.pending.delete(k);
      if (set.dead) return bm.close();
      set.bitmaps.set(k, bm);
      // Let go of the frames furthest from the angle, never one on screen.
      while (set.bitmaps.size > FRAME_KEEP) {
        let far = -1;
        let farD = -1;
        for (const key of set.bitmaps.keys()) {
          const b = set.bitmaps.get(key);
          if (b === set.texA.image || b === set.texB.image) continue;
          const d = ring(set, key, set.at);
          if (d > farD) {
            farD = d;
            far = key;
          }
        }
        if (far < 0) break;
        set.bitmaps.get(far)?.close();
        set.bitmaps.delete(far);
      }
    })
    .catch(() => set.pending.delete(k));
}

/** The frame nearest fractional frame `f`. Never a blend of two: two poses
    a few degrees apart, crossfaded, doubled every edge and ripple and the
    crystal read as blurred while it turned (owner, Oct 2026). */
function showFrames(set: FrameSet, f: number) {
  set.at = f;
  const n = set.count;
  const k0 = Math.round(f) % n;
  const k1 = k0;
  for (let d = -FRAME_AHEAD; d <= FRAME_AHEAD; d++) decodeFrame(set, (k0 + d + n) % n);
  let a = set.bitmaps.get(k0);
  let b = a;
  let ka = k0;
  let kb = k1;
  let blend = 0;
  if (!a || !b) {
    // Not decoded yet: hold the nearest frame that is.
    let near: ImageBitmap | undefined;
    let kn = k0;
    for (let d = 0; d <= n / 2 && !near; d++) {
      for (const k of [(k0 - d + n) % n, (k1 + d) % n]) {
        const bm = set.bitmaps.get(k);
        if (bm) {
          near = bm;
          kn = k;
          break;
        }
      }
    }
    if (!near) return null;
    a = b = near;
    ka = kb = kn;
    blend = 0;
  }
  // One upload per frame change: with a single frame on screen, both
  // samplers read the same texture (uploading it twice cost a hitch).
  if (set.texA.image !== a) {
    set.texA.image = a;
    set.texA.needsUpdate = true;
  }
  if (a === b) return { a: set.texA, b: set.texA, blend, ka, kb };
  if (set.texB.image !== b) {
    set.texB.image = b;
    set.texB.needsUpdate = true;
  }
  return { a: set.texA, b: set.texB, blend, ka, kb };
}

/** Far off screen: free the decoded frames (the fetched files stay). */
function releaseFrames(set: FrameSet) {
  if (!set.bitmaps.size) return;
  set.texA.image = undefined;
  set.texB.image = undefined;
  set.bitmaps.forEach((bm) => bm.close());
  set.bitmaps.clear();
}

/** Critically damped spring towards `target` (Game Programming Gems 4). */
function spring(cur: number, target: number, vel: { v: number }, smooth: number, dt: number) {
  const omega = 2 / smooth;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * decay;
  return target + (change + temp) * decay;
}

function disposeFrames(set: FrameSet) {
  set.dead = true;
  set.bitmaps.forEach((bm) => bm.close());
  set.bitmaps.clear();
  set.texA.dispose();
  set.texB.dispose();
}

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* How many times each envelope triangle is split in four for the hover
   mesh. The exported envelope (~12k triangles, edges ~0.057) read as too
   wide a mesh with big gaps (owner's call: "more meshy"); one split halves
   the spacing. The faces are flat, so every split triangle still lies on
   the same surface and the mesh keeps registering with the render. */
const MESH_SPLITS = 1;

/** Non-indexed envelope with per-face normals and barycentrics. */
function envelopeGeometry(meta: Meta) {
  const { positions: p, indices: idx } = meta.envelope;
  // Split each triangle into four by its edge midpoints, MESH_SPLITS times.
  let corners: number[] = [];
  for (let t = 0; t < idx.length; t++) corners.push(p[idx[t] * 3], p[idx[t] * 3 + 1], p[idx[t] * 3 + 2]);
  for (let s = 0; s < MESH_SPLITS; s++) {
    const next: number[] = [];
    for (let t = 0; t < corners.length; t += 9) {
      const A = corners.slice(t, t + 3);
      const B = corners.slice(t + 3, t + 6);
      const C = corners.slice(t + 6, t + 9);
      const mid = (u: number[], v: number[]) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
      const ab = mid(A, B);
      const bc = mid(B, C);
      const ca = mid(C, A);
      next.push(...A, ...ab, ...ca, ...ab, ...B, ...bc, ...ca, ...bc, ...C, ...ab, ...bc, ...ca);
    }
    corners = next;
  }
  const tris = corners.length / 9;
  const pos = new Float32Array(corners);
  const nor = new Float32Array(tris * 9);
  const bar = new Float32Array(tris * 9);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromArray(pos, t * 9);
    b.fromArray(pos, t * 9 + 3);
    c.fromArray(pos, t * 9 + 6);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    for (let k = 0; k < 3; k++) {
      n.toArray(nor, t * 9 + k * 3);
      bar[t * 9 + k * 3 + k] = 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('faceNormal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('bary', new THREE.BufferAttribute(bar, 3));

  const verts = p.length / 3;
  const seeds = new Float32Array(verts);
  for (let i = 0; i < verts; i++) seeds[i] = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  points.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));

  return { wire: geo, glints: points };
}

type Props = {
  index: number;
  /** Base path of the published crystal, e.g. '/crystals/v8'. */
  src: string;
  focusIndex: number;
  /** Rendered instead if the crystal's files can't be loaded. */
  fallback: ReactNode;
};

export function IceCrystal({ index, src, focusIndex, fallback }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  const [meta, setMeta] = useState<Meta | null>(null);
  const [failed, setFailed] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const plateRef = useRef<THREE.Group>(null);
  const opacityRef = useRef(0);
  const hoverRef = useRef(0);
  const frameRef = useRef(-1);

  /* --- Data ---------------------------------------------------------- */
  useEffect(() => {
    let live = true;
    fetch(`${src}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
      .then((m: Meta) => live && setMeta(m))
      .catch((e) => {
        console.error('[IceCrystal] metadata failed, showing the shard:', e);
        archiveState.plateFailed[index] = true;
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [src, index]);

  /* --- Materials ------------------------------------------------------ */
  const mats = useMemo(() => {
    const projection = {
      uView: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Matrix4() },
      uPose: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() },
      uHalf: { value: new THREE.Vector2(0.4, 0.5) },
    };
    const trail = {
      uWake: { value: Array.from({ length: WAKE }, () => new THREE.Vector4(0, 0, 1, 0)) },
      uWakeDir: { value: Array.from({ length: WAKE }, () => new THREE.Vector2(0, 1)) },
      uWakeReach: { value: 0.2 }, // how far the arms spread, plate heights
      uWakeBreak: { value: WAKE_BREAK / WAKE_LIFE },
      uAspect: { value: 0.8 },
    };
    const plate = new THREE.ShaderMaterial({
      vertexShader: PLATE_VERTEX,
      fragmentShader: PLATE_FRAGMENT,
      uniforms: {
        uMap: { value: null as THREE.Texture | null },
        uMap2: { value: null as THREE.Texture | null },
        uBlend: { value: 0 },
        uStacked: { value: 0 },
        uTexelY: { value: 0.0002 },
        uOpacity: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    /* Projection and trail uniform objects are shared, so each frame's pose
       and pointer are written once for both overlays. */
    const wire = new THREE.ShaderMaterial({
      vertexShader: WIRE_VERTEX,
      fragmentShader: WIRE_FRAGMENT,
      uniforms: {
        ...projection,
        ...trail,
        uColor: { value: WIRE_COLOR },
        uHalo: { value: WIRE_HALO },
        uOpacity: { value: 0 },
        uPixelRatio: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    });
    const glint = new THREE.ShaderMaterial({
      vertexShader: GLINT_VERTEX,
      fragmentShader: GLINT_FRAGMENT,
      uniforms: {
        ...projection,
        ...trail,
        uColor: { value: WIRE_COLOR },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uSize: { value: 15 },
        uPixelRatio: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    });
    return { plate, wire, glint, projection, trail };
  }, []);

  useEffect(() => {
    const dpr = Math.min(gl.getPixelRatio(), 2);
    mats.wire.uniforms.uPixelRatio.value = dpr;
    mats.glint.uniforms.uPixelRatio.value = dpr;
  }, [gl, mats]);

  const geo = useMemo(() => (meta ? envelopeGeometry(meta) : null), [meta]);

  useEffect(() => {
    if (!meta) return;
    rowMajor(mats.projection.uView.value, meta.view);
    rowMajor(mats.projection.uProj.value, meta.proj);
    mats.projection.uCam.value.fromArray(meta.camera);
    mats.projection.uHalf.value.set(meta.aspect * 0.5, 0.5);
    mats.trail.uAspect.value = meta.aspect;
  }, [meta, mats]);

  /* --- Poster, then video or frames ----------------------------------- */
  const media = useRef<{
    video?: HTMLVideoElement;
    videoTex?: THREE.VideoTexture;
    poster?: THREE.Texture;
    frames?: FrameSet;
    playing: boolean;
    still: boolean;
  }>({ playing: false, still: false });

  useEffect(() => {
    if (!meta) return;
    const m = media.current;
    const turning = meta.loop === 'turn';
    /* A turn follows the reader's own scroll, so it runs under reduced
       motion too (as the held Experience chapter does); only the old
       self-playing sway is held still there. */
    m.still = !turning && reducedMotion();
    const mid = turning ? 0 : Math.floor(meta.frames / 2);
    frameRef.current = mid;

    new THREE.TextureLoader().load(
      `${src}.webp`,
      (tex) => {
        tex.colorSpace = THREE.NoColorSpace; // linearised in the shader
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        m.poster = tex;
        if (!m.playing) {
          mats.plate.uniforms.uMap.value = tex;
          mats.plate.uniforms.uMap2.value = tex;
          mats.plate.uniforms.uBlend.value = 0;
          mats.plate.uniforms.uStacked.value = 0;
        }
      },
      undefined,
      // No poster means the crystal was never published: the shard stands in.
      () => {
        archiveState.plateFailed[index] = true;
        setFailed(true);
      },
    );

    if (m.still) return;

    if (turning) {
      const set = frameSet(`${src}/`, meta.frames);
      m.frames = set;
      return () => {
        disposeFrames(set);
        m.frames = undefined;
        m.playing = false;
      };
    }

    const video = document.createElement('video');
    video.muted = true;
    video.loop = !turning;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    /* Nothing streams until the gallery first comes on screen (play() in the
       frame loop starts the download). Phones show cards, never the gallery,
       so they never fetch the video at all. */
    video.preload = 'none';
    video.src = `${src}.mp4`;
    m.video = video;

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    m.videoTex = tex;

    /* The loop is the sweep there and back: map the presented frame's
       media time to the rendered frame, so the wire uses the same pose as
       the picture. requestVideoFrameCallback gives the exact frame; the
       ticker fallback below reads currentTime instead. */
    const period = meta.frames * 2 - 2;
    const toPose = (t: number) => {
      if (turning) return Math.min(Math.floor(t * meta.fps + 0.001), meta.frames - 1);
      const k = Math.round(t * meta.fps) % period;
      return k < meta.frames ? k : period - k;
    };
    let handle = 0;
    const hasRvfc = 'requestVideoFrameCallback' in video;
    const onFrame = (_: number, info: { mediaTime: number }) => {
      frameRef.current = toPose(info.mediaTime);
      handle = video.requestVideoFrameCallback(onFrame);
    };
    if (hasRvfc) handle = video.requestVideoFrameCallback(onFrame);

    const onPlaying = () => {
      m.playing = true;
      mats.plate.uniforms.uMap.value = tex;
      mats.plate.uniforms.uStacked.value = 1;
      mats.plate.uniforms.uTexelY.value = 0.5 / Math.max(video.videoHeight, 1);
    };
    video.addEventListener('playing', onPlaying, { once: true });
    // A turning crystal is never played, only stepped: show the video once
    // its first stepped frame is in, and flag every later one.
    const onSeeked = () => {
      if (!m.playing) onPlaying();
      tex.needsUpdate = true;
    };
    if (turning) video.addEventListener('seeked', onSeeked);
    // Start mid-sweep, the pose the poster shows, so the swap doesn't jump.
    video.addEventListener(
      'loadedmetadata',
      () => {
        video.currentTime = mid / meta.fps;
      },
      { once: true },
    );
    (video as HTMLVideoElement & { _toPose?: typeof toPose; _rvfc?: boolean })._toPose = toPose;
    (video as HTMLVideoElement & { _rvfc?: boolean })._rvfc = hasRvfc;

    return () => {
      if (hasRvfc) video.cancelVideoFrameCallback(handle);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('seeked', onSeeked);
      video.pause();
      video.removeAttribute('src');
      video.load();
      tex.dispose();
      m.video = undefined;
      m.videoTex = undefined;
      m.playing = false;
    };
  }, [meta, src, mats, index]);

  useEffect(() => {
    const m = media.current;
    return () => {
      m.poster?.dispose();
      mats.plate.dispose();
      mats.wire.dispose();
      mats.glint.dispose();
    };
  }, [mats]);

  useEffect(() => {
    return () => {
      geo?.wire.dispose();
      geo?.glints.dispose();
    };
  }, [geo]);

  /* --- Frame ---------------------------------------------------------- */
  const tmp = useMemo(
    () => ({
      ray: new THREE.Raycaster(),
      plane: new THREE.Plane(),
      ndc: new THREE.Vector2(),
      hit: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      inv: new THREE.Matrix4(),
      path: Array.from({ length: WAKE - 1 }, () => ({ u: 0, v: 0, born: -1e9, s: 0, dx: 0, dy: 1 })),
      pathHead: 0,
      chimed: -1e9,
      lastU: -1, // pointer last frame, plate uv; -1 = not on this crystal
      lastV: -1,
      liveU: 0, // the wake's tip: the pointer, or where it was last seen
      liveV: 0,
      speed: 0, // smoothed, plate heights per second
      accX: 0, // recent steps, summed and fading
      accY: 0,
      headX: 0, // their direction: the heading
      headY: 1,
      roll: new THREE.Quaternion(),
      zAxis: new THREE.Vector3(0, 0, 1),
      rate: 1,
      turn: 0, // the turn on screen, radians, sprung
      turnVel: { v: 0 },
      wanted: -1, // the frame last asked of the video
    }),
    [],
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 30);
    const time = state.clock.elapsedTime;
    const group = groupRef.current;
    const plate = plateRef.current;
    if (!group || !plate || !meta) return;

    const presence = archiveState.presenceSmooth;
    const isOpen = focusIndex === index;
    const someoneOpen = focusIndex !== -1;
    const crowdFade = someoneOpen && !isOpen ? 0.18 : 1;

    /* Where this crystal's slot is on screen: 0 centred, ±1 a full screen
       height above or below. Drives the transit roll and the edge fade. */
    const slotEl = archiveState.slots[index];
    let t = 0;
    if (slotEl && slotEl.isConnected) {
      const r = slotEl.getBoundingClientRect();
      if (r.height > 0) t = (r.top + r.height / 2 - size.height / 2) / size.height;
    }
    const a = Math.abs(t);
    const turning = meta.loop === 'turn';
    /* A sway crystal fades from a third of a screen out, so two cross-
       dissolve through the middle. A turning one travels the whole way, out
       over the top edge, before the next turns up from below (the
       reference), so it only fades as it leaves the screen. */
    const edgeFade = turning ? 1 - smoothstep(0.72, 1.0, a) : 1 - smoothstep(0.3, 0.72, a);
    const opacity = presence * crowdFade * edgeFade;
    opacityRef.current = opacity;
    group.visible = opacity > 0.01;

    /* Play only while this crystal is on screen: three 896x2240 streams
       decoding off screen would be waste. Scrolling spins the sway up a
       little, so a crystal turns as it rolls through. */
    const m = media.current;
    if (m.frames && turning) {
      /* The turn, from where the crystal is: -half a turn coming in at the
         bottom, face-on at the centre, +half going out at the top, on a
         spring. A jump (a nav link, a reload mid-page) lands at once. */
      const target = Math.min(Math.max(-t / TURN_SPAN, -1), 1) * Math.PI;
      if (Math.abs(target - tmp.turn) > Math.PI) {
        tmp.turn = target;
        tmp.turnVel.v = 0;
      } else {
        tmp.turn = spring(tmp.turn, target, tmp.turnVel, TURN_SMOOTH, dt);
      }
      const set = m.frames;
      if (a < 1.4) loadFrames(set);
      const f = (((tmp.turn / (Math.PI * 2)) * meta.frames) % meta.frames + meta.frames) % meta.frames;
      const shown = a > TURN_RELEASE ? (releaseFrames(set), null) : showFrames(set, f);
      if (shown) {
        const u = mats.plate.uniforms;
        u.uMap.value = shown.a;
        u.uMap2.value = shown.b;
        u.uBlend.value = shown.blend;
        u.uStacked.value = 0;
        m.playing = true;
        frameRef.current = shown.blend < 0.5 ? shown.ka : shown.kb;
      }
    } else if (m.video) {
      if (group.visible && m.video.paused) m.video.play().catch(() => {});
      else if (!group.visible && !m.video.paused) m.video.pause();
      tmp.rate = damp(tmp.rate, 1 + Math.min(Math.abs(scrollState.velocity) * 3, 2.5), 4, dt);
      if (Math.abs(m.video.playbackRate - tmp.rate) > 0.04) m.video.playbackRate = tmp.rate;
      const v = m.video as HTMLVideoElement & { _toPose?: (t: number) => number; _rvfc?: boolean };
      if (!v._rvfc && v._toPose && m.playing) frameRef.current = v._toPose(v.currentTime);
    }

    // Rise into place with the chapter, like the shards did.
    group.position.y = damp(group.position.y, -0.12 + presence * 0.12, 3, dt);

    // Face the camera (the render was made head-on), rolled by the transit.
    const still = media.current.still;
    tmp.roll.setFromAxisAngle(tmp.zAxis, still || turning ? 0 : t * ROLL);
    plate.quaternion.copy(camera.quaternion).multiply(tmp.roll);
    plate.scale.setScalar(1 - TRANSIT_SCALE * Math.min(a, 1));
    /* A barely-there float on top of the rendered sway, each crystal on its
       own phase, so the row never bobs in step. Still under reduced motion. */
    plate.position.y = still ? 0 : Math.sin(time * 0.55 + index * 1.9) * 0.007;
    plate.updateMatrixWorld();

    const hovered = archiveState.hovered === index || isOpen;
    hoverRef.current = damp(hoverRef.current, hovered ? 1 : 0, 6, dt);

    /* Pointer → plate uv. The wake's tip follows the pointer every frame;
       a point of its path is laid down at most every WAKE_GAP while it
       moves. */
    let step = 0;
    let su = 0;
    let sv = 0;
    if (archiveState.hovered === index) {
      const { x, y } = archiveState.pointer;
      tmp.ndc.set((x / size.width) * 2 - 1, -((y / size.height) * 2 - 1));
      tmp.ray.setFromCamera(tmp.ndc, camera);
      tmp.normal.set(0, 0, 1).applyQuaternion(plate.getWorldQuaternion(new THREE.Quaternion()));
      tmp.plane.setFromNormalAndCoplanarPoint(tmp.normal, plate.getWorldPosition(tmp.hit));
      if (tmp.ray.ray.intersectPlane(tmp.plane, tmp.hit)) {
        tmp.inv.copy(plate.matrixWorld).invert();
        tmp.hit.applyMatrix4(tmp.inv);
        const u = tmp.hit.x / meta.aspect + 0.5;
        const v = tmp.hit.y + 0.5;
        if (tmp.lastU >= 0) {
          // Arriving only notes where the pointer is: no wake until it moves.
          su = (u - tmp.lastU) * meta.aspect;
          sv = v - tmp.lastV;
          step = Math.hypot(su, sv);
        }
        tmp.lastU = u;
        tmp.lastV = v;
        tmp.liveU = u;
        tmp.liveV = v;
      }
    } else {
      // Off the crystal, forget the pointer: coming back must not count the
      // distance travelled while away. The tip stays where it was and fades.
      tmp.lastU = -1;
    }
    // Pointer events and frames don't line up, so read speed smoothed: a
    // frame without an event must not flicker the wake.
    tmp.speed = damp(tmp.speed, dt > 0 ? step / dt : 0, 7, dt);
    if (step > 1e-6) {
      // Recent steps, summed raw and fading: normalising the sum itself
      // would let each new step barely turn it.
      const keep = Math.exp(-dt * 10);
      tmp.accX = tmp.accX * keep + su;
      tmp.accY = tmp.accY * keep + sv;
      const l = Math.hypot(tmp.accX, tmp.accY);
      if (l > 1e-6) {
        tmp.headX = tmp.accX / l;
        tmp.headY = tmp.accY / l;
      }
    }
    // A square root, so a nudge of a few pixels still shows.
    const strength = Math.sqrt(Math.min(tmp.speed / WAKE_FULL, 1));
    const newest = tmp.path[tmp.pathHead];
    const fromNewest = Math.hypot((tmp.liveU - newest.u) * meta.aspect, tmp.liveV - newest.v);
    if (time - newest.born >= WAKE_GAP && fromNewest > WAKE_STILL && strength > 0.02) {
      // A first point after a pause starts a fresh wake: chime with it.
      if (time - newest.born > WAKE_BREAK || time - tmp.chimed > WAKE_CHIME) {
        tmp.chimed = time;
        sound.sparkle(0.45 + 0.55 * strength, tmp.ndc.x);
      }
      tmp.pathHead = (tmp.pathHead + 1) % (WAKE - 1);
      const w = tmp.path[tmp.pathHead];
      w.u = tmp.liveU;
      w.v = tmp.liveV;
      w.born = time;
      w.s = strength;
      w.dx = tmp.headX;
      w.dy = tmp.headY;
    }
    const wakeU = mats.trail.uWake.value;
    const wakeD = mats.trail.uWakeDir.value;
    wakeU[0].set(tmp.liveU, tmp.liveV, 0, strength);
    wakeD[0].set(tmp.headX, tmp.headY);
    for (let k = 1; k < WAKE; k++) {
      const w = tmp.path[(tmp.pathHead - (k - 1) + (WAKE - 1)) % (WAKE - 1)];
      wakeU[k].set(w.u, w.v, Math.min((time - w.born) / WAKE_LIFE, 1), w.s);
      wakeD[k].set(w.dx, w.dy);
    }

    /* Pose of the frame on screen. */
    const f = Math.min(Math.max(frameRef.current, 0), meta.frames - 1);
    rowMajor(mats.projection.uPose.value, meta.poses[f]);

    mats.plate.uniforms.uOpacity.value = opacity;
    const overlay = opacity * hoverRef.current;
    mats.wire.uniforms.uOpacity.value = overlay;
    mats.glint.uniforms.uOpacity.value = overlay;
    mats.glint.uniforms.uTime.value = time;
  });

  if (failed) return <>{fallback}</>;

  return (
    <group ref={groupRef}>
      <group ref={plateRef}>
        {meta && (
          <mesh renderOrder={5} material={mats.plate}>
            <planeGeometry args={[meta.aspect, 1]} />
          </mesh>
        )}
        {geo && <mesh geometry={geo.wire} material={mats.wire} renderOrder={6} frustumCulled={false} />}
        {geo && <points geometry={geo.glints} material={mats.glint} renderOrder={7} frustumCulled={false} />}
      </group>
    </group>
  );
}
