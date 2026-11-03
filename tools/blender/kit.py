"""Shared modelling helpers for the farm's machines, in the farm's own frame (x forward, y up, z across, left is -z):
three bevel classes per leaf, extrusions along each axis, plates, rails, hoses, crawler belts, the pack export."""
import math, os

import bpy
import bmesh
from mathutils import Matrix, Vector

import lib
from lib import Model


class Combo:
    """Three bevel classes per leaf: hard (small round on every edge), round (big pressed-panel radius), soft (none)."""

    def __init__(self, name):
        self.hard = Model(name)
        self.round = Model(name + "_r")

    def __getattr__(self, k):
        return getattr(self.hard, k)

    def finish(self):
        a = self.round.finish(bevel_width=0.035, bevel_segments=3)
        for o in a:
            o.name = o.name + "_round"
        b = self.hard.finish(bevel_width=0.009, bevel_segments=1)
        by = {o.name: o for o in b}
        outl = list(b)
        for o in a:
            leaf = o.name[: -len("_round")]
            if leaf in by:
                bpy.ops.object.select_all(action="DESELECT")
                o.select_set(True)
                by[leaf].select_set(True)
                bpy.context.view_layer.objects.active = by[leaf]
                bpy.ops.object.join()
            else:
                o.name = leaf
                o.data.name = leaf
                outl.append(o)
        return outl


def xsection(m, leaf, sec, x0, x1, model=None):
    """A cross-section (z, y) extruded along x from x0 to x1."""
    tgt = model or m
    bm = tgt.bm(leaf)
    a = [bm.verts.new((x0, y, z)) for z, y in sec]
    b = [bm.verts.new((x1, y, z)) for z, y in sec]
    n = len(sec)
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(a[::-1])
    bm.faces.new(b)


def side(m, leaf, prof, z0, z1, model=None):
    """A side profile (x, y) extruded across from z0 to z1."""
    (model or m).extrude_profile(leaf, prof, min(z0, z1), max(z0, z1))


def plate(m, leaf, corners, t, soft=False):
    """A plate of thickness t over four corners (in order round its edge)."""
    c = [Vector(p) for p in corners]
    n = (c[1] - c[0]).cross(c[3] - c[0]).normalized() * (t / 2)
    bm = m.bm(leaf, soft=soft)
    lo = [bm.verts.new(p - n) for p in c]
    hi = [bm.verts.new(p + n) for p in c]
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(4):
        bm.faces.new((lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]))


def zbox(m, leaf, x0, x1, y0, y1, z0, z1, model=None):
    (model or m).box(leaf, x0, x1, y0, y1, min(z0, z1), max(z0, z1))


def cyl_z(m, leaf, x, y, z0, z1, r, sides=20):
    m.tube(leaf, (x, y, z0), (x, y, z1), r, sides)


def rail(m, leaf, pts, h, post=0.8, r=0.022):
    """A handrail at height h over a polyline, a knee rail under it, posts every ~0.8 m, rounded corners."""
    top = [(p[0], p[1] + h, p[2]) for p in pts]
    knee = [(p[0], p[1] + h * 0.55, p[2]) for p in pts]
    m.path(leaf, top, r, 8, soft=True)
    m.path(leaf, knee, r * 0.75, 8, soft=True)
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        n = max(1, round((b - a).length / post))
        for k in range(n + (1 if i == len(pts) - 2 else 0)):
            q = a.lerp(b, k / n)
            m.tube(leaf, q, (q.x, q.y + h, q.z), r * 0.9, 8)


def hose(m, pts, r=0.016, leaf="parts.black"):
    m.path(leaf, pts, r, 6, soft=True)




def hull_loop(wheels, n=64):
    """The loop a belt runs round a set of wheels [(x, y, r)]: their convex hull, counter-clockwise from the bottom
    (as src/kit/running.ts beltLoop builds it), as (point, outward normal) pairs evenly spaced along it."""
    pts = []
    for x, y, r in wheels:
        for k in range(64):
            a = k / 64 * 2 * math.pi
            pts.append((x + math.cos(a) * r, y + math.sin(a) * r))
    pts.sort()
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    hull = lower[:-1] + upper[:-1]
    cum = [0.0]
    for i in range(len(hull)):
        a, b = hull[i], hull[(i + 1) % len(hull)]
        cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total = cum[-1]
    out = []
    j = 0
    for i in range(n):
        s = i / n * total
        while cum[j + 1] < s:
            j += 1
        a, b = hull[j], hull[(j + 1) % len(hull)]
        f = (s - cum[j]) / ((cum[j + 1] - cum[j]) or 1)
        tx, ty = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(tx, ty) or 1
        out.append(((a[0] + tx * f, a[1] + ty * f), (ty / ln, -tx / ln)))
    return out


def belt(m, leaf, loop, cx, z, w, t=0.07):
    """A moulded rubber belt round a loop: carcass from the loop out to t, rounded edges, a groove down its middle."""
    bm = m.bm(leaf, soft=True)
    sec = [(0.0, -w / 2 + 0.02), (0.012, -w / 2), (t - 0.012, -w / 2), (t, -w / 2 + 0.02), (t, -0.02), (t - 0.008, -0.01),
           (t - 0.008, 0.01), (t, 0.02), (t, w / 2 - 0.02), (t - 0.012, w / 2), (0.012, w / 2), (0.0, w / 2 - 0.02)]
    rings = [[bm.verts.new((cx + px + nx * o, py + ny * o, z + d)) for o, d in sec] for (px, py), (nx, ny) in loop]
    k = len(sec)
    for i in range(len(rings)):
        r0, r1 = rings[i], rings[(i + 1) % len(rings)]
        for j in range(k):
            bm.faces.new((r0[j], r0[(j + 1) % k], r1[(j + 1) % k], r1[j]))


def track_wheel(m, rubber, rim, steel, black, x, y, z, r, w, twin=0.2, bolts=8):
    """A rubber-tyred track wheel, twinned either side of the belt's guide horns, on a dished centre with bolts."""
    for dz in ((-twin, twin) if twin else (0.0,)):
        zc = z + dz
        hw = w / 2
        cyl_z(m, rubber, x, y, zc - hw, zc + hw, r - 0.005, 40 if r > 0.3 else 28)
        cyl_z(m, rim, x, y, zc - hw - 0.005, zc + hw + 0.005, r * (0.82 if r > 0.3 else 0.64), 36 if r > 0.3 else 24)
        if r > 0.3:
            for f in (-1, 1):
                cyl_z(m, rim, x, y, zc + f * (hw + 0.005), zc + f * (hw + 0.02), r * 0.34, 24)
                for k in range(bolts):
                    a = 2 * math.pi * k / bolts
                    cyl_z(m, steel, x + math.cos(a) * r * 0.24, y + math.sin(a) * r * 0.24, zc + f * (hw + 0.02), zc + f * (hw + 0.04), 0.017, 6)
                for k in range(6):
                    a = 2 * math.pi * (k + 0.5) / 6
                    cyl_z(m, black, x + math.cos(a) * r * 0.58, y + math.sin(a) * r * 0.58, zc + f * (hw + 0.005), zc + f * (hw + 0.01), r * 0.12, 12)


def crawler_lug(m, leaf, w):
    """One chevron lug of a crawler belt, its base at the origin standing up along +y (instanced round the belt)."""
    for s in (-1, 1):
        bm_ = m.bm(leaf)
        prof = [(-0.035, 0.0), (0.035, 0.0), (0.022, 0.05), (-0.022, 0.05)]
        L = w * 0.48
        mt = Matrix.Translation((0, 0, s * w * 0.23)) @ Matrix.Rotation(s * 0.5, 4, "Y")
        a = [bm_.verts.new(mt @ Vector((x, y, -L / 2))) for x, y in prof]
        b = [bm_.verts.new(mt @ Vector((x, y, L / 2))) for x, y in prof]
        for i in range(4):
            bm_.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
        bm_.faces.new(a[::-1])
        bm_.faces.new(b)


def lamp_box(m, black, lamp, x, y0, y1, z0, z1, face=1):
    """A work lamp facing +x (face 1) or -x: a dark housing with its lens proud of it."""
    zbox(m, black, x - face * 0.07, x, y0, y1, z0, z1)
    zbox(m, lamp, x, x + face * 0.012, y0 + 0.025, y1 - 0.025, min(z0, z1) + 0.025, max(z0, z1) - 0.025)


def export(out, name, obs, tag="model"):
    """One pack: the objects' meshes by leaf name. 'whole' marks it as a model built afresh (see src/real/realize.ts)."""
    bpy.context.scene["whole"] = 1
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.select_set(True)
    path = os.path.join(out, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=False, export_apply=False, export_materials="NONE",
                              export_normals=True, export_texcoords=False, export_animations=False, export_skins=False, export_morph=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_extras=True)
    print(f"[{tag}] {name}: {lib.tris(obs)} tris: " + ", ".join(f"{o.name}={lib.tris([o])}" for o in obs), flush=True)
    for ob in obs:
        bpy.data.objects.remove(ob, do_unlink=True)
