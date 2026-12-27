"""
GitHub profile banner: a bead-built engineer conducting five screens of ice,
one per role (trader, coder, orchestrator, forward deployed, product), in the
socials stage's chamber.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P art/scripts/profile_banner.py -- \
      --scale 0.4 --samples 32 --out /tmp/b.png            # preview
  ... --scale 1 --samples 48 --publish                     # final -> docs/profile-banner.webp

--font takes JetBrains Mono (the .woff2 next/font leaves in .next/static/media
works); without it the labels fall back to Blender's own face. --draft shortens
light paths for a quicker look.

Beads are Cycles point clouds (true spheres). The figure is a signed distance
field, its surface packed with beads by dart throwing.
"""

import hashlib
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stage_world as sw  # noqa: E402

SCALE = sw.arg('scale', 1.0)
SAMPLES = sw.arg('samples', 48)
OUT = sw.arg('out', os.path.join(sw.ROOT, 'art', 'out', 'profile_banner.png'))
FONT = sw.arg('font', '')
W, H = 2400, 1000
FLOOR = sw.PEDESTAL_TOP
FIGURE = 1.16  # life size reads small in a banner

rng = np.random.default_rng(7)
random.seed(7)


# --------------------------------------------------------------------------
# Materials
# --------------------------------------------------------------------------

def bead_mat(name, color, rough=0.32, glow=0.0, coat=0.4):
    m, b = sw.principled(name, **{'Base Color': (*color, 1), 'Roughness': rough, 'Coat Weight': coat})
    if glow:
        b.inputs['Emission Color'].default_value = (*color, 1)
        b.inputs['Emission Strength'].default_value = glow
    return m


def ice_mat():
    """Clear slate ice: a tint through the depth, not a fog."""
    m, b = sw.principled('Ice', **{
        'Base Color': (0.05, 0.085, 0.13, 1), 'Roughness': 0.05, 'IOR': 1.31,
        'Transmission Weight': 0.75, 'Coat Weight': 0.6, 'Coat Roughness': 0.04,
    })
    nt = m.node_tree
    mp = sw.mapped(nt, 1.0)
    # Cloudy veins in the depth, and a faint ripple so reflections break.
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 1.7, 7.0
    n.inputs['Distortion'].default_value = 1.6
    nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.38, (0.022, 0.040, 0.066, 1)
    e[1].position, e[1].color = 0.78, (0.15, 0.23, 0.32, 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.12, 0.05
    nt.links.new(n.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def rind_mat():
    """The knapped edge: bright, frosted breaks."""
    m, _ = sw.principled('Rind', **{
        'Base Color': (0.72, 0.82, 0.91, 1), 'Roughness': 0.32, 'IOR': 1.31,
        'Transmission Weight': 0.45, 'Emission Color': (0.75, 0.88, 1.0, 1), 'Emission Strength': 0.12,
    })
    return m


# --------------------------------------------------------------------------
# Beads
# --------------------------------------------------------------------------

def cloud(name, pts, radii, mat, matrix=None):
    pts = np.asarray(pts, dtype=np.float32).reshape(-1, 3)
    radii = np.broadcast_to(np.asarray(radii, dtype=np.float32), (len(pts),))
    pc = bpy.data.pointclouds.new(name)
    pc.resize(len(pts))
    pc.attributes['position'].data.foreach_set('vector', pts.ravel())
    ra = pc.attributes.get('radius') or pc.attributes.new('radius', 'FLOAT', 'POINT')
    ra.data.foreach_set('value', np.ascontiguousarray(radii))
    pc.materials.append(mat)
    ob = bpy.data.objects.new(name, pc)
    if matrix is not None:
        ob.matrix_world = matrix
    bpy.context.scene.collection.objects.link(ob)
    return ob


# --------------------------------------------------------------------------
# The figure
# --------------------------------------------------------------------------

def cone(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1) - (ra + (rb - ra) * t)


def blob(p, c, r):
    r = np.array(r, float)
    q = (p - np.array(c, float)) / r
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / r, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def smin(ds, k):
    d = ds[0]
    for e in ds[1:]:
        h = np.clip(0.5 + 0.5 * (e - d) / k, 0, 1)
        d = e + (d - e) * h - k * h * (1 - h)
    return d


HUB = (0, 0.115)  # where the head falls on the orchestrator's screen
HAND = {-1: (-0.80, 0.26, 1.60), 1: (0.80, 0.26, 1.60)}


def hoodie(p):
    parts = [
        cone(p, (-0.115, 0, 1.36), (0.115, 0, 1.36), 0.108, 0.108),
        cone(p, (-0.082, 0, 1.22), (0.082, 0, 1.22), 0.108, 0.108),
        cone(p, (0, 0, 1.36), (0, 0, 0.98), 0.125, 0.125),
        cone(p, (-0.070, 0, 1.04), (0.070, 0, 1.04), 0.114, 0.114),
        cone(p, (-0.078, 0, 0.94), (0.078, 0, 0.94), 0.116, 0.116),
        blob(p, (0, -0.085, 1.47), (0.155, 0.085, 0.10)),  # hood, lying on the back
    ]
    for s in (-1, 1):
        parts += [
            cone(p, (s * 0.20, 0, 1.385), (s * 0.47, 0.07, 1.27), 0.074, 0.060),
            cone(p, (s * 0.47, 0.07, 1.27), (s * 0.73, 0.22, 1.51), 0.060, 0.044),
        ]
    return smin(parts, 0.075)


def trousers(p):
    parts = [cone(p, (-0.07, 0, 0.86), (0.07, 0, 0.86), 0.112, 0.112)]
    for s in (-1, 1):
        parts += [
            cone(p, (s * 0.095, 0, 0.82), (s * 0.145, 0.02, 0.48), 0.098, 0.074),
            cone(p, (s * 0.145, 0.02, 0.48), (s * 0.185, -0.01, 0.12), 0.074, 0.060),
        ]
    return smin(parts, 0.03)


def shoes(p):
    return np.minimum(*[
        smin([cone(p, (s * 0.185, -0.05, 0.055), (s * 0.215, 0.15, 0.045), 0.056, 0.048)], 0.02)
        for s in (-1, 1)])


def skin(p):
    parts = [cone(p, (0, 0.0, 1.46), (0, 0.015, 1.60), 0.054, 0.052)]
    d = smin(parts, 0.02)
    for s in (-1, 1):
        x, y, z = HAND[s]
        hand = [blob(p, (x, y, z), (0.036, 0.030, 0.052))]
        for k, f in enumerate((-0.030, -0.010, 0.010, 0.030)):  # open fingers
            hand.append(cone(p, (x + f * 0.7, y, z + 0.03), (x + f * 1.7 + s * 0.02, y + 0.02, z + 0.105 - abs(f) * 0.5), 0.011, 0.008))
        hand.append(cone(p, (x - s * 0.02, y, z), (x - s * 0.075, y + 0.01, z + 0.045), 0.013, 0.009))
        d = np.minimum(d, smin(hand, 0.012))
    return d


def hair(p):
    return smin([blob(p, (0, 0.015, 1.705), (0.093, 0.112, 0.122)), blob(p, (0, -0.012, 1.745), (0.098, 0.108, 0.098))], 0.03)


def phones(p):
    q = p - np.array((0, 0.01, 1.715))
    ringd = np.hypot(np.hypot(q[:, 0] / 1.0, q[:, 2] / 1.22) - 0.112, q[:, 1]) - 0.013
    band = np.maximum(ringd, -q[:, 2])
    cups = np.minimum(*[cone(p, (s * 0.098, 0.01, 1.70), (s * 0.128, 0.01, 1.70), 0.046, 0.042) for s in (-1, 1)])
    return np.minimum(band, cups)


def pack(sdf, lo, hi, spacing, others=(), tries=110000):
    """Beads on the surface, no two nearer than `spacing`."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    near = []
    while sum(map(len, near)) < tries:
        q = rng.uniform(lo, hi, (400000, 3))
        near.append(q[np.abs(sdf(q)) < 0.025])
    p = np.concatenate(near)[:tries]
    e = 1e-3
    for _ in range(5):
        d = sdf(p)
        g = np.stack([sdf(p + np.eye(3)[i] * e) - sdf(p - np.eye(3)[i] * e) for i in range(3)], 1) / (2 * e)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        p = p - g * d[:, None]
    p = p[np.abs(sdf(p)) < 2e-3]
    for o in others:  # buried under another part
        p = p[o(p) > -0.004]
    grid, out, s2 = {}, [], spacing * spacing
    cells = np.floor(p / spacing).astype(int)
    for q, c in zip(p.tolist(), cells.tolist()):
        ok = True
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for k in (-1, 0, 1):
                    for o in grid.get((c[0] + i, c[1] + j, c[2] + k), ()):
                        if (q[0] - o[0]) ** 2 + (q[1] - o[1]) ** 2 + (q[2] - o[2]) ** 2 < s2:
                            ok = False
                            break
                    if not ok:
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            grid.setdefault(tuple(c), []).append(q)
            out.append(q)
    return np.array(out)


def packed(name, sdf, box, gap, over):
    """Packing takes most of a minute; keep it until the shape changes."""
    probe = np.random.default_rng(1).uniform(*box, (4000, 3))
    shape = np.concatenate([f(probe) for f in (sdf, *over)] + [[gap]])
    key = hashlib.sha1(np.round(shape, 5).tobytes()).hexdigest()[:12]
    path = os.path.join(sw.ROOT, 'art', 'out', 'beads', f'{name}-{key}.npy')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        np.save(path, pack(sdf, *box, gap, over))
    return np.load(path)


def figure():
    m = Matrix.Translation((0, 0, FLOOR)) @ Matrix.Scale(FIGURE, 4)
    pearl = bead_mat('Pearl', (0.80, 0.86, 0.92), 0.3)
    slate = bead_mat('Slate', (0.045, 0.062, 0.09), 0.35)
    ink = bead_mat('Ink', (0.02, 0.027, 0.04), 0.3)
    tone = bead_mat('Skin', (0.36, 0.44, 0.53), 0.4)
    blue = bead_mat('Cups', (0.03, 0.26, 0.52), 0.22, glow=0.35)
    box = ((-1, -0.3, 0), (1, 0.45, 1.95))
    parts = [
        ('Hoodie', hoodie, (skin,), pearl, 0.0145),
        ('Trousers', trousers, (hoodie,), slate, 0.0145),
        ('Shoes', shoes, (trousers,), pearl, 0.014),
        ('Hair', hair, (phones,), ink, 0.0115),
        ('Skin', skin, (hoodie, hair), tone, 0.0095),
        ('Phones', phones, (), blue, 0.0085),
    ]
    for name, sdf, over, mat, gap in parts:
        pts = packed(name, sdf, box, gap, over)
        cloud(name, pts, gap * rng.uniform(0.52, 0.58, len(pts)), mat, m)
        # A solid heart, so the ground never speckles through the gaps.
        g = np.stack(np.meshgrid(*[np.arange(a, b, 0.016) for a, b in zip(*box)], indexing='ij'), -1).reshape(-1, 3)
        g = g[sdf(g) < -0.014]
        if len(g):
            cloud(name + 'Heart', g, 0.0138, mat, m)
        print(name, len(pts), len(g))


# --------------------------------------------------------------------------
# The screens
# --------------------------------------------------------------------------

def line(a, b, gap):
    a, b = np.array(a, float), np.array(b, float)
    n = max(2, int(round(np.linalg.norm(b - a) / gap)) + 1)
    return a + (b - a) * np.linspace(0, 1, n)[:, None]


def poly(pts, gap):
    return np.concatenate([line(p, q, gap) for p, q in zip(pts, pts[1:])])


def disc(c, r, gap):
    out = [np.array([c])]
    for k in range(1, int(r / gap) + 1):
        n = max(6, int(math.tau * k))
        a = np.arange(n) / n * math.tau
        out.append(np.stack([c[0] + np.cos(a) * k * gap, c[1] + np.sin(a) * k * gap], 1))
    return np.concatenate(out)


def circle(c, r, gap):
    n = int(math.tau * r / gap)
    a = np.arange(n) / n * math.tau
    return np.stack([c[0] + np.cos(a) * r, c[1] + np.sin(a) * r], 1)


def box(x0, y0, x1, y1, gap):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)], gap)


def fill(x0, y0, x1, y1, gap):
    xs = np.linspace(x0, x1, max(1, int(round((x1 - x0) / gap)) + 1))
    ys = np.linspace(y0, y1, max(1, int(round((y1 - y0) / gap)) + 1))
    return np.stack(np.meshgrid(xs, ys), -1).reshape(-1, 2)


# Each returns [(points, radius, 'white' | 'blue' | 'dim')] in panel units:
# x and y in about -0.62..0.62, the label sits below.

def art_trader():
    o = [-.42, -.30, -.36, -.20, -.08, -.16, .02, .16, .08, .24]
    c = [-.30, -.36, -.20, -.08, -.16, .02, .16, .08, .24, .42]
    up, down, wick = [], [], []
    for i, (a, b) in enumerate(zip(o, c)):
        x = -0.585 + i * 0.13
        lo, hi = min(a, b), max(a, b)
        (up if b > a else down).append(fill(x - 0.032, lo, x + 0.032, hi, 0.0215))
        wick.append(line((x, lo - 0.09), (x, lo - 0.02), 0.02))
        wick.append(line((x, hi + 0.02), (x, hi + 0.08), 0.02))
    grid = [line((-0.64, y), (0.64, y), 0.045) for y in (-0.45, -0.15, 0.15, 0.45)]
    return [(np.concatenate(up), 0.0115, 'white'), (np.concatenate(down), 0.0115, 'blue'),
            (np.concatenate(wick), 0.0075, 'white'), (np.concatenate(grid), 0.0045, 'dim')]


def art_coder():
    g = 0.021
    mark = [poly([(-0.27, 0.50), (-0.52, 0.27), (-0.27, 0.04)], g), poly([(0.27, 0.50), (0.52, 0.27), (0.27, 0.04)], g),
            line((0.09, 0.56), (-0.09, -0.02), g)]
    thick = np.concatenate([m + d for m in mark for d in ((0, 0), (0.021, 0), (-0.021, 0))])
    white, blue = [], []
    rows = [[(-.55, -.30, 'b'), (-.24, .10, 'w')], [(-.43, -.12, 'w'), (-.06, .30, 'w')],
            [(-.43, -.25, 'b'), (-.19, .16, 'w'), (.22, .44, 'b')], [(-.55, -.40, 'w')]]
    for r, row in enumerate(rows):
        for a, b, k in row:
            y = -0.17 - r * 0.115
            (blue if k == 'b' else white).append(np.concatenate([line((a, y + d), (b, y + d), 0.02) for d in (0, 0.02)]))
    return [(thick, 0.0118, 'white'), (np.concatenate(white), 0.0095, 'white'), (np.concatenate(blue), 0.0095, 'blue')]


def art_orchestrator():
    """The conductor's own head stands where the hub is, ringed by it."""
    hub = HUB
    nodes = [(-0.99, 0.30), (-0.55, 0.36), (0.55, 0.36), (0.99, 0.30), (-0.99, -0.34), (0.99, -0.34), (-0.60, -0.14), (0.60, -0.14)]
    links = [(hub, nodes[1]), (hub, nodes[2]), (hub, nodes[6]), (hub, nodes[7]), (nodes[1], nodes[0]), (nodes[2], nodes[3]),
             (nodes[6], nodes[4]), (nodes[7], nodes[5]), (nodes[6], nodes[0]), (nodes[7], nodes[3])]
    edge = np.concatenate([line(a, b, 0.024) for a, b in links])
    keep = np.ones(len(edge), bool)
    for c, r in [(hub, 0.36)] + [(n, 0.115) for n in nodes]:
        keep &= np.hypot(edge[:, 0] - c[0], edge[:, 1] - c[1]) > r
    packets = np.array([np.array(a) + (np.array(b) - np.array(a)) * t for (a, b), t in zip(links, (.78, .74, .8, .76, .5, .45, .5, .55, .4, .6))])
    white = np.concatenate([circle(n, 0.09, 0.021) for n in nodes] + [circle(hub, 0.33, 0.021), circle(hub, 0.308, 0.021)])
    blue = np.concatenate([disc(n, 0.045, 0.021) for n in nodes])
    return [(edge[keep], 0.0075, 'white'), (white, 0.0112, 'white'), (blue, 0.011, 'blue'), (packets, 0.024, 'blue')]


def art_deployed():
    n, R = 620, 0.50
    k = np.arange(n) + 0.5
    z = 1 - 2 * k / n
    a = math.pi * (1 + 5 ** 0.5) * k
    s = np.sqrt(1 - z * z)
    p = np.stack([np.cos(a) * s, z, np.sin(a) * s], 1)
    p = p[p[:, 2] > 0.02]
    c = np.array((0, 0.06))

    def at(lat, lon, h=1.0):
        la, lo = math.radians(lat), math.radians(lon)
        return np.array((math.cos(la) * math.sin(lo), math.sin(la), math.cos(la) * math.cos(lo))) * h
    home = at(12, 18)
    sites = [at(48, -42), at(38, 58), at(-32, -30), at(-38, 40), at(5, -62)]
    arcs = []
    for q in sites:
        w = math.acos(np.clip(home @ q, -1, 1))
        t = np.linspace(0, 1, 34)[:, None]
        v = (np.sin((1 - t) * w) * home + np.sin(t * w) * q) / math.sin(w)
        arcs.append(v * (1 + 0.28 * np.sin(t * math.pi)))
    arcs = np.concatenate(arcs)[:, :2] * R + c
    pins = np.concatenate([disc(q[:2] * R + c, 0.034, 0.018) for q in sites])
    return [(p[:, :2] * R + c, 0.0072, 'dim2'), (circle(c, R, 0.02), 0.0075, 'white'), (arcs, 0.0095, 'blue'),
            (pins, 0.0105, 'white'), (disc(home[:2] * R + c, 0.055, 0.02), 0.0115, 'white'),
            (circle(home[:2] * R + c, 0.095, 0.021), 0.008, 'white')]


def art_product():
    g = 0.021
    white = [box(-0.60, -0.46, 0.60, 0.54, g), line((-0.60, 0.40), (0.60, 0.40), g), line((-0.30, -0.46), (-0.30, 0.40), g)]
    dots = np.array([(-0.53, 0.47), (-0.46, 0.47), (-0.39, 0.47)])
    side = [fill(-0.52, y, -0.40 + d, y + 0.018, 0.02) for y, d in ((0.27, 0.02), (0.15, -0.02), (0.03, 0.02), (-0.09, -0.03))]
    bars = [fill(x, -0.12, x + 0.055, -0.12 + h, 0.0215) for x, h in ((-0.18, 0.13), (-0.05, 0.22), (0.08, 0.18), (0.21, 0.33), (0.34, 0.42))]
    button = fill(-0.18, -0.35, 0.16, -0.25, 0.0215)
    cur = np.array([(0, 0), (0, -0.21), (0.05, -0.165), (0.085, -0.235), (0.115, -0.22), (0.085, -0.15), (0.15, -0.15), (0, 0)]) + (0.30, -0.22)
    return [(np.concatenate(white), 0.0092, 'white'), (dots, 0.017, 'blue'), (np.concatenate(side), 0.009, 'dim2'),
            (np.concatenate(bars), 0.0112, 'white'), (button, 0.0112, 'blue'), (poly(cur, 0.017), 0.0112, 'white')]


def slab(name, w, h, d, ice, rind):
    """A sheet of ice: flat faces, and an edge broken into facets."""
    import bmesh
    bm = bmesh.new()

    def loop(y, grow, wob):
        pts = []
        corner = 0.07
        per = [((-w / 2 + corner, -h / 2), (w / 2 - corner, -h / 2)), ((w / 2, -h / 2 + corner), (w / 2, h / 2 - corner)),
               ((w / 2 - corner, h / 2), (-w / 2 + corner, h / 2)), ((-w / 2, h / 2 - corner), (-w / 2, -h / 2 + corner))]
        for (a, b), nrm in zip(per, ((0, -1), (1, 0), (0, 1), (-1, 0))):
            n = 9 if a[1] == b[1] else 8
            for t in ts[n]:
                j = grow + random.uniform(-wob, wob)
                pts.append(bm.verts.new((a[0] + (b[0] - a[0]) * t + nrm[0] * j, y, a[1] + (b[1] - a[1]) * t + nrm[1] * j)))
        return pts
    ts = {n: [0] + sorted((k + random.uniform(-0.3, 0.3)) / (n - 1) for k in range(1, n - 1)) + [1] for n in (8, 9)}
    front, mid, back = loop(-d / 2, 0, 0.012), loop(0, 0.045, 0.028), loop(d / 2, 0, 0.012)
    n = len(front)
    f0, f1 = bm.faces.new(front), bm.faces.new(list(reversed(back)))
    f0.material_index = f1.material_index = 0
    for a, b in ((front, mid), (mid, back)):
        for k in range(n):
            j = (k + 1) % n
            for tri in ((a[k], b[k], b[j]), (a[k], b[j], a[j])):
                bm.faces.new(tri).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(ice)
    me.materials.append(rind)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


#          label               art              x      y     z     w     h    yaw  unit
SCREENS = [
    ('TRADER',           art_trader,       -3.62, 1.55, 0.02, 1.62, 1.74,  34, 1.08),
    ('CODER',            art_coder,        -2.02, 2.75, 0.22, 1.62, 1.74,  17, 1.08),
    ('ORCHESTRATOR',     art_orchestrator,  0.00, 3.30, 1.06, 2.62, 1.62,   0, 1.08),
    ('FORWARD DEPLOYED', art_deployed,      2.02, 2.75, 0.22, 1.62, 1.74, -17, 1.08),
    ('PRODUCT ENGINEER', art_product,       3.62, 1.55, 0.02, 1.62, 1.74, -34, 1.08),
]


def screens():
    ice, rind = ice_mat(), rind_mat()
    mats = {
        'white': bead_mat('Lit', (0.86, 0.94, 1.0), glow=1.6),
        'blue': bead_mat('LitBlue', (0.01, 0.34, 0.78), glow=1.5),
        'dim': bead_mat('Dim', (0.45, 0.58, 0.70), glow=0.35),
        'dim2': bead_mat('Dim2', (0.55, 0.70, 0.84), glow=0.7),
    }
    font = bpy.data.fonts.load(FONT) if FONT else None
    for label, art, x, y, z, w, h, yaw, unit in SCREENS:
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
        slab(label, w, h, 0.16, ice, rind).matrix_world = m
        top = art is art_orchestrator  # its foot is behind the shoulders
        lift = -0.10 if top else 0.12
        for pts, r, kind in art():
            p3 = np.stack([pts[:, 0] * unit, np.full(len(pts), -0.105), pts[:, 1] * unit + lift], 1)
            cloud(f'{label}-{kind}', p3, r * unit, mats[kind], m)
        cu = bpy.data.curves.new(label, 'FONT')
        cu.body = label
        cu.align_x, cu.align_y = 'CENTER', 'CENTER'
        cu.size = 0.158
        cu.space_character = 1.04
        cu.offset = 0.0022
        if font:
            cu.font = font
        cu.materials.append(mats['white'])
        t = bpy.data.objects.new(f'{label}-label', cu)
        t.matrix_world = m @ Matrix.Translation((0, -0.095, h / 2 - 0.17 if top else -h / 2 + 0.16)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        bpy.context.scene.collection.objects.link(t)


def threads():
    """Strands of beads from the hands to the screens they conduct: a short
    reach to the near one, an arc over its top to the far one."""
    blue, white, br, wr = [], [], [], []
    for s in (-1, 1):
        hx, hy, hz = HAND[s]
        a = Vector((hx * FIGURE, hy * FIGURE, FLOOR + (hz + 0.09) * FIGURE))
        for label, _, x, y, z, w, h, yaw, _u in SCREENS:
            if x * s <= 0:
                continue
            far = abs(x) > 3
            rot = Matrix.Rotation(math.radians(yaw), 4, 'Z')
            for k in range(4):
                u = -s * (w / 2 - 0.12 - 0.17 * k)
                end = Vector((x, y, z)) + rot @ Vector((u, -0.02, h / 2 + 0.02))
                d = end - a
                rise = (0.62 if far else 0.30) + 0.05 * k
                b1 = a + Vector((d.x * 0.18, d.y * 0.15, rise))
                b2 = end + Vector((-d.x * 0.22, -d.y * 0.2, rise * 0.9))
                n = int((b1 - a).length + (b2 - b1).length + (end - b2).length) * 45 + 45
                phase = random.random() * 6
                for i in range(n):
                    t = i / n
                    q = a * (1 - t) ** 3 + b1 * 3 * t * (1 - t) ** 2 + b2 * 3 * t * t * (1 - t) + end * t ** 3
                    spread = 0.004 * math.sin(math.pi * t)
                    q += Vector((random.gauss(0, spread), random.gauss(0, spread), random.gauss(0, spread)))
                    r = 0.0062 + 0.0050 * max(0, math.sin(t * 19 + phase)) ** 6
                    if random.random() < 0.25:
                        white.append(q), wr.append(r)
                    else:
                        blue.append(q), br.append(r)
    cloud('Threads', blue, br, bead_mat('Thread', (0.01, 0.27, 0.58), 0.25, glow=0.4))
    cloud('ThreadsPale', white, wr, bead_mat('ThreadPale', (0.75, 0.88, 1.0), 0.25, glow=0.5))


# --------------------------------------------------------------------------

def area(name, loc, target, size, power, color):
    li = bpy.data.lights.new(name, 'AREA')
    li.size, li.energy, li.color = size, power, color
    ob = bpy.data.objects.new(name, li)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = False
    ob.visible_transmission = False
    ob.visible_glossy = False
    bpy.context.scene.collection.objects.link(ob)


def main():
    scene = sw.reset()
    c = scene.cycles
    c.samples = SAMPLES
    c.use_auto_tile = False  # tiles come out a shade apart on Metal
    scene.render.resolution_x, scene.render.resolution_y = int(W * SCALE), int(H * SCALE)
    sw.sky(scene)
    sw.chamber()
    bpy.data.objects.remove(bpy.data.objects['Cage'])

    data = bpy.data.cameras.new('Banner')
    data.sensor_fit = 'VERTICAL'
    data.angle_y = math.radians(25)
    data.clip_end = 600
    cam = bpy.data.objects.new('Banner', data)
    scene.collection.objects.link(cam)
    cam.location = (0, -7.6, 0.15)
    cam.rotation_euler = (Vector((0, 0, 0.09)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    area('Key', (-3.5, -4.5, 4.0), (0, 0, 0), 2.5, 260, (0.95, 0.97, 1.0))
    area('Rim', (2.5, 2.2, 3.4), (0, 0, 0.2), 1.6, 220, (0.75, 0.88, 1.0))

    scene.view_settings.look = 'AgX - High Contrast'
    # The stage's haze suits a live mark; here it only greyed the ice.
    bpy.data.objects.remove(bpy.data.objects['Haze'])
    if '--draft' in sw.args:
        c.max_bounces = c.transmission_bounces = 5

    figure()
    screens()
    threads()

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    scene.render.filepath = OUT
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    if '--publish' in sw.args:
        web = os.path.join(sw.ROOT, 'docs', 'profile-banner.webp')
        os.makedirs(os.path.dirname(web), exist_ok=True)
        scene.render.image_settings.file_format = 'WEBP'
        scene.render.image_settings.quality = 90
        bpy.data.images['Render Result'].save_render(filepath=web)
        print('PUBLISHED', web)
    print('WROTE', OUT)


main()
