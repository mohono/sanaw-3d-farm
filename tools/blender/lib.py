"""Shared Blender helpers for the Virtual Farm's realistic models.

Everything is authored in the farm's own frame (x forward, y up, z across, metres) and exported as is
(export_yup=False), so a model lands exactly where the code-built one stood.
"""
import json, math, os, random, sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_object(name, bm, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def from_tris(name, pos, uv=None, weld=1e-4):
    """A mesh object from flat triangle soup, welded so that edges can be bevelled."""
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("UVMap") if uv else None
    n = len(pos) // 9
    for t in range(n):
        vs = [bm.verts.new((pos[t * 9 + i * 3], pos[t * 9 + i * 3 + 1], pos[t * 9 + i * 3 + 2])) for i in range(3)]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            continue
        if layer:
            for i, l in enumerate(f.loops):
                l[layer].uv = (uv[(t * 3 + i) * 2], uv[(t * 3 + i) * 2 + 1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bm.normal_update()
    ob = to_object(name, bm, smooth=True)
    bm.free()
    return ob


def apply_modifiers(ob):
    bpy.context.view_layer.objects.active = ob
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)


def bevel(ob, width=0.012, segments=1, angle=32):
    """Soften every hard edge: real pressed and cast parts have no razor corners, and the small round catches the light."""
    m = ob.modifiers.new("bevel", "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.harden_normals = True
    m.use_clamp_overlap = True
    m.miter_outer = "MITER_ARC"
    w = ob.modifiers.new("weighted", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    apply_modifiers(ob)


def sharpen(ob, angle=38):
    ob.data.set_sharp_from_angle(angle=math.radians(angle))


def hemisphere(rng, n):
    d = []
    for _ in range(n):
        u, v = rng.random(), rng.random()
        r = math.sqrt(u)
        a = 2 * math.pi * v
        d.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0, 1 - u)))))
    return d


def bake_occlusion(objects, ground=True, rays=20, reach=1.6, extra=None):
    """Ray-traced contact darkening per vertex, stored as the active colour attribute (r = open sky, 1 = fully open)."""
    verts, polys = [], []
    for ob in list(objects) + list(extra or []):
        me = ob.data
        base = len(verts)
        mw = ob.matrix_world
        verts.extend(mw @ v.co for v in me.vertices)
        polys.extend([base + i for i in p.vertices] for p in me.polygons)
    if ground:
        base = len(verts)
        s = 60.0
        verts.extend(Vector(p) for p in ((-s, 0, -s), (s, 0, -s), (s, 0, s), (-s, 0, s)))
        polys.append([base, base + 1, base + 2, base + 3])
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)
    rng = random.Random(7)
    dirs = hemisphere(rng, rays)
    for ob in objects:
        me = ob.data
        me.calc_loop_triangles()
        attr = me.color_attributes.new("Occ", "FLOAT_COLOR", "POINT")
        me.color_attributes.active_color = attr
        values = [0.0] * (len(me.vertices) * 4)
        mw = ob.matrix_world
        rot = mw.to_3x3()
        for v in me.vertices:
            n = (rot @ v.normal).normalized()
            t = n.orthogonal().normalized()
            b = n.cross(t)
            o = mw @ v.co + n * 0.006
            open_ = 0.0
            for d in dirs:
                w = t * d.x + b * d.y + n * d.z
                hit = tree.ray_cast(o, w, reach)
                if hit[0] is None:
                    open_ += 1.0
                else:
                    open_ += min(1.0, hit[3] / reach) ** 1.5
            a = open_ / len(dirs)
            i = v.index * 4
            values[i] = values[i + 1] = values[i + 2] = a
            values[i + 3] = 1.0
        attr.data.foreach_set("color", values)
        me.update()


def export_glb(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=False,
        export_apply=False,
        export_materials="NONE",
        export_normals=True,
        export_texcoords=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
    )


def tris(objects):
    total = 0
    for ob in objects:
        ob.data.calc_loop_triangles()
        total += len(ob.data.loop_triangles)
    return total


# ---- shape kit for sculpted models ------------------------------------------------------------

class Part:
    """All the geometry one leaf of a model has: `hard` pieces get their edges bevelled, `soft` ones stay flowing surfaces."""

    def __init__(self):
        self.hard = bmesh.new()
        self.soft = bmesh.new()


class Model:
    def __init__(self, name):
        self.name = name
        self.parts = {}

    def _part(self, leaf):
        return self.parts.setdefault(leaf, Part())

    def bm(self, leaf, soft=False):
        p = self._part(leaf)
        return p.soft if soft else p.hard

    # hard pieces
    def box(self, leaf, x0, x1, y0, y1, z0, z1, m=None):
        bm = self.bm(leaf)
        r = bmesh.ops.create_cube(bm, size=1.0)
        vs = r["verts"]
        mat = Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1))
        if m:
            mat = m @ mat
        bmesh.ops.transform(bm, matrix=mat, verts=vs)
        return vs

    def tube(self, leaf, a, b, r, sides=10, r1=None, caps=True, soft=False):
        a, b = Vector(a), Vector(b)
        d = b - a
        bm = self.bm(leaf, soft=soft)
        res = bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=sides, radius1=r, radius2=r if r1 is None else r1, depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), verts=res["verts"])

    def path(self, leaf, pts, r, sides=8, soft=True):
        """A pipe or hose along a polyline, its corners rounded by subdividing them on a Catmull-Rom."""
        pts = [Vector(p) for p in pts]
        fine = []
        for i in range(len(pts) - 1):
            p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
            for k in range(6):
                t = k / 6
                fine.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
        fine.append(pts[-1])
        bm = self.bm(leaf, soft=soft)
        rings = []
        for i, c in enumerate(fine):
            d = (fine[min(i + 1, len(fine) - 1)] - fine[max(i - 1, 0)]).normalized()
            n = d.orthogonal().normalized() if i == 0 else (rings_n - d * rings_n.dot(d)).normalized()
            rings_n = n
            b = d.cross(n)
            rings.append([bm.verts.new(c + (n * math.cos(a) + b * math.sin(a)) * r) for a in (2 * math.pi * s / sides for s in range(sides))])
        for i in range(len(rings) - 1):
            for s in range(sides):
                bm.faces.new((rings[i][s], rings[i][(s + 1) % sides], rings[i + 1][(s + 1) % sides], rings[i + 1][s]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])

    def drum(self, leaf, x, y, z, r, w, sides=20, soft=False):
        self.tube(leaf, (x, y, z - w / 2), (x, y, z + w / 2), r, sides, soft=soft)

    def extrude_profile(self, leaf, prof, z0, z1, m=None):
        """A side profile (x, y) as a solid between two z planes: fenders, brackets, plates."""
        bm = self.bm(leaf)
        a = [bm.verts.new((x, y, z0)) for x, y in prof]
        b = [bm.verts.new((x, y, z1)) for x, y in prof]
        n = len(prof)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(a[::-1])
        bm.faces.new(b)
        if m:
            bmesh.ops.transform(bm, matrix=m, verts=a + b)

    def loft(self, leaf, rings, close_ends=True, soft=True):
        """A smooth skin through rings of equal vertex count, in order along the body."""
        bm = self.bm(leaf, soft=soft)
        vs = [[bm.verts.new(p) for p in r] for r in rings]
        n = len(rings[0])
        for i in range(len(vs) - 1):
            for s in range(n):
                bm.faces.new((vs[i][s], vs[i][(s + 1) % n], vs[i + 1][(s + 1) % n], vs[i + 1][s]))
        if close_ends:
            bm.faces.new(vs[0][::-1])
            bm.faces.new(vs[-1])

    def finish(self, bevel_width=0.012, bevel_segments=1, subdiv_soft=0):
        """Weld hard pieces, bevel them, keep soft ones flowing: one mesh object per leaf."""
        out = []
        for leaf, p in self.parts.items():
            obs = []
            if len(p.hard.verts):
                bmesh.ops.recalc_face_normals(p.hard, faces=p.hard.faces)
                h = to_object(leaf + "_h", p.hard)
                bevel(h, bevel_width, bevel_segments)
                obs.append(h)
            if len(p.soft.verts):
                bmesh.ops.recalc_face_normals(p.soft, faces=p.soft.faces)
                s = to_object(leaf + "_s", p.soft)
                if subdiv_soft:
                    m = s.modifiers.new("sub", "SUBSURF")
                    m.levels = subdiv_soft
                    apply_modifiers(s)
                sharpen(s, 50)
                obs.append(s)
            p.hard.free()
            p.soft.free()
            bpy.ops.object.select_all(action="DESELECT")
            for o in obs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            if len(obs) > 1:
                bpy.ops.object.join()
            ob = bpy.context.view_layer.objects.active
            ob.name = leaf.replace(".", "__")
            ob.data.name = ob.name
            out.append(ob)
        return out


def superellipse(cx, cy, cz_half, h_half, n=24, p=3.2, x=None):
    """A ring across the body at this x: rounded-rectangle section, centre at y=cy."""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        z = cz_half * math.copysign(abs(c) ** (2 / p), c)
        y = h_half * math.copysign(abs(s) ** (2 / p), s)
        pts.append((cx if x is None else x, cy + y, z))
    return pts


def lug_tyre(M, tyre_leaf, rim_leaf, r, w, lugs=22, rim_ratio=0.6, sides=56):
    """A traction tyre: bulged sidewall, chevron bars running in from each shoulder; and its dished rim with hub and nuts."""
    rr = r * rim_ratio
    lug = r * 0.058
    body = r - lug
    prof = [
        (rr + 0.012, -w * 0.47), (rr + 0.03, -w * 0.5), (rr + (body - rr) * 0.35, -w * 0.54), (rr + (body - rr) * 0.68, -w * 0.53),
        (body * 0.965, -w * 0.47), (body * 0.993, -w * 0.33), (body, 0.0), (body * 0.993, w * 0.33), (body * 0.965, w * 0.47),
        (rr + (body - rr) * 0.68, w * 0.53), (rr + (body - rr) * 0.35, w * 0.54), (rr + 0.03, w * 0.5), (rr + 0.012, w * 0.47),
    ]
    rings = []
    for k in range(sides):
        a = 2 * math.pi * k / sides
        rings.append([(math.cos(a) * pr, math.sin(a) * pr, z) for pr, z in prof])
    bm = M.bm(tyre_leaf, soft=True)
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    for k in range(sides):
        for j in range(len(prof) - 1):
            bm.faces.new((vs[k][j], vs[k][j + 1], vs[(k + 1) % sides][j + 1], vs[(k + 1) % sides][j]))
    # the bars: from the shoulder, sweeping back to just past the centre line
    pitch = 2 * math.pi / lugs
    lw = min(0.11, r * 0.11)
    hb = M.bm(tyre_leaf)
    for k in range(lugs):
        for side in (-1, 1):
            a0 = k * pitch + (0.5 * pitch if side > 0 else 0)
            segs = 5
            top, bot = [], []
            for i in range(segs + 1):
                t = i / segs
                z = side * (w * 0.53 - t * w * 0.5)
                a = a0 + t * pitch * 0.62
                rad = body * (0.965 + 0.035 * min(1, t * 2.2)) - 0.004
                # taller at the shoulder, as real bars are
                out_r = rad + lug * (1.08 - 0.28 * t)
                half = lw / 2 / max(r, 0.1)
                top.append((Vector((math.cos(a - half) * out_r, math.sin(a - half) * out_r, z)), Vector((math.cos(a + half) * out_r, math.sin(a + half) * out_r, z))))
                bot.append((Vector((math.cos(a - half) * rad, math.sin(a - half) * rad, z)), Vector((math.cos(a + half) * rad, math.sin(a + half) * rad, z))))
            ring = [[hb.verts.new(p) for p in (bot[i][0], top[i][0], top[i][1], bot[i][1])] for i in range(segs + 1)]
            for i in range(segs):
                for s in range(4):
                    hb.faces.new((ring[i][s], ring[i][(s + 1) % 4], ring[i + 1][(s + 1) % 4], ring[i + 1][s]))
            hb.faces.new(ring[0][::-1])
            hb.faces.new(ring[-1])
    # the rim: a deep steel dish, its flange, the centre plate, the hub and wheel nuts
    rs = 40
    dish = [(rr * 1.03, -w * 0.47), (rr * 1.0, -w * 0.45), (rr * 0.985, -w * 0.2), (rr * 0.965, w * 0.16), (rr * 0.82, w * 0.24), (rr * 0.5, w * 0.27), (rr * 0.36, w * 0.3), (rr * 0.33, w * 0.36), (0.0, w * 0.37)]
    bm2 = M.bm(rim_leaf, soft=True)
    rvs = [[bm2.verts.new((math.cos(2 * math.pi * k / rs) * pr, math.sin(2 * math.pi * k / rs) * pr, z)) for pr, z in dish[:-1]] for k in range(rs)]
    c = bm2.verts.new((0, 0, dish[-1][1]))
    for k in range(rs):
        for j in range(len(dish) - 2):
            bm2.faces.new((rvs[k][j], rvs[k][j + 1], rvs[(k + 1) % rs][j + 1], rvs[(k + 1) % rs][j]))
        bm2.faces.new((rvs[k][-1], c, rvs[(k + 1) % rs][-1]))
    # back face and outer flange
    for k in range(rs):
        a = 2 * math.pi * k / rs
    for k in range(12):
        a = 2 * math.pi * k / 12
        x, y = math.cos(a) * rr * 0.46, math.sin(a) * rr * 0.46
        M.tube(rim_leaf, (x, y, w * 0.26), (x, y, w * 0.31), 0.024, 6)
    for k in range(10):
        a = 2 * math.pi * (k + 0.5) / 10
        x, y = math.cos(a) * rr * 0.72, math.sin(a) * rr * 0.72
        M.tube(rim_leaf, (x, y, w * 0.23), (x, y, w * 0.26), 0.05, 10)
    # the back of the wheel, seen from the machine's inner side
    back = [(rr * 1.0, -w * 0.45), (rr * 0.5, -w * 0.3), (0.0, -w * 0.28)]
    bvs = [[bm2.verts.new((math.cos(2 * math.pi * k / rs) * pr, math.sin(2 * math.pi * k / rs) * pr, z)) for pr, z in back[:-1]] for k in range(rs)]
    c2 = bm2.verts.new((0, 0, back[-1][1]))
    for k in range(rs):
        bm2.faces.new((bvs[(k + 1) % rs][0], bvs[(k + 1) % rs][1], bvs[k][1], bvs[k][0]))
        bm2.faces.new((c2, bvs[k][1], bvs[(k + 1) % rs][1]))


def argv_after_dashes():
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
