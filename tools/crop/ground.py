"""The low plants and the cut field, from real geometry:
  grass.png  (with --atlas) eight side-view cells on transparency: four of grass (dry and green blades, seed heads),
             four of the stubs a combine leaves with straw at their feet
  stubble    (with --tile) a seamless tile of cut field seen from a drone's angle, like tools/crop/canopy.py: rows of
             stubs, chopped straw lying every way, scanned soil beneath

    blender -b --factory-startup --python tools/crop/ground.py -- --out DIR --atlas --tile [--samples 32]
"""
import argparse, math, os, random, sys

sys.path.insert(0, os.path.expanduser("~/Projects/sanaw-farm-film/blender/lib"))
import bpy
import numpy as np
from mathutils import Vector

import crops, mat
from crops import STEM, LEAF, Acc
from mat import srgb

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--atlas", action="store_true")
ap.add_argument("--tile", action="store_true")
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--size", type=int, default=2048)
a = ap.parse_args(argv)
os.makedirs(a.out, exist_ok=True)

GREENS = [(0.42, 0.50, 0.24), (0.36, 0.46, 0.20), (0.50, 0.54, 0.28), (0.45, 0.47, 0.25)]
DRIES = [(0.72, 0.64, 0.42), (0.64, 0.56, 0.36), (0.78, 0.70, 0.50)]


def blade(acc, rng, base, tint, ln, wid):
    """One grass blade: a ribbon that rises, arcs over, and tapers to a point."""
    phi = rng.uniform(0, 2 * math.pi)
    out = Vector((math.cos(phi), math.sin(phi), 0))
    side = out.cross(Vector((0, 0, 1))).normalized()
    lean = rng.uniform(0.1, 0.55)
    droop = rng.uniform(0.0, 0.5)
    prev = None
    n = 6
    twist = rng.uniform(-1.2, 1.2)
    for k in range(n + 1):
        f = k / n
        p = base + out * (ln * lean * f * f) + Vector((0, 0, ln * (f - droop * f * f * f)))
        w = wid * (1 - f) ** 0.7 + 0.0002
        sv = (side * math.cos(twist * f) + out * math.sin(twist * f)) * w
        pair = (acc.vert(p - sv, tint), acc.vert(p + sv, tint))
        if prev:
            acc.face((prev[0], prev[1], pair[1], pair[0]), LEAF)
        prev = pair


def seed_head(acc, rng, base, tint, h):
    """A thin stalk with a small open seed head on top."""
    phi = rng.uniform(0, 2 * math.pi)
    d = Vector((math.cos(phi), math.sin(phi), 0)) * rng.uniform(0.04, 0.16)
    top = base + d + Vector((0, 0, h))
    crops._tube(acc, [base, base + d * 0.3 + Vector((0, 0, h * 0.6)), top], [0.0013, 0.001, 0.0008], 3, tint, STEM)
    for k in range(10):
        t = k / 9
        c = top + Vector((0, 0, t * 0.07))
        o = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.2, 1))).normalized() * rng.uniform(0.012, 0.03) * (1.1 - t)
        v0, v1, v2 = acc.vert(c, tint), acc.vert(c + o + Vector((0.002, 0, 0)), tint), acc.vert(c + o * 1.3, tint)
        acc.face((v0, v1, v2), STEM)


def grass_mesh(name, seed, mats):
    rng = random.Random(seed)
    acc = Acc()
    # a tussock: several shoots close together, blades long and short, some gone to seed
    for _ in range(rng.randint(3, 5)):
        c = Vector((rng.gauss(0, 0.05), rng.gauss(0, 0.05), 0))
        for _ in range(rng.randint(10, 18)):
            dry = rng.random() < 0.38
            tint = crops._tint(rng, DRIES if dry else GREENS, late=0)
            blade(acc, rng, c + Vector((rng.gauss(0, 0.02), rng.gauss(0, 0.02), 0)), tint, rng.uniform(0.18, 0.58), rng.uniform(0.002, 0.004))
        if rng.random() < 0.8:
            for _ in range(rng.randint(1, 3)):
                seed_head(acc, rng, c, crops._tint(rng, DRIES, late=0), rng.uniform(0.42, 0.62))
    return acc.mesh(name, mats)


def setup_cycles(sc, samples):
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "8"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"


def white_sky(sc):
    w = bpy.data.worlds.new("White")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    sc.world = w


def neutral():
    """Per-instance and field-wide tints aren't wanted in a tile or an atlas."""
    for m_ in bpy.data.materials:
        if m_.node_tree and any(n.type == "ATTRIBUTE" for n in m_.node_tree.nodes):
            for nd in m_.node_tree.nodes:
                if nd.type == "MAP_RANGE":
                    nd.inputs["To Min"].default_value = nd.inputs["To Max"].default_value = 1.0


def instances(name, meshes, xyz, var, rot, scl):
    coll = bpy.data.collections.new(name + "_c")
    for i, me in enumerate(meshes):
        coll.objects.link(bpy.data.objects.new(f"{i:03d}_{name}", me))
    return crops.points_object(name, xyz, var, rot, scl, crops.scatter_tree(name + "_gn", coll))


if a.atlas:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    setup_cycles(sc, a.samples)
    white_sky(sc)
    W, HG, HS = 0.8, 0.7, 0.28  # a cell's size in metres: grass, and stubs (both drawn into the same pixels)
    mats = crops.materials("Grass", occlusion=0.0)
    straw_mats = crops.materials("Straw", occlusion=0.0)
    grass = [grass_mesh(f"g{i}", 300 + i, mats) for i in range(10)]
    stubs = [crops.plant_mesh(f"s{i}", 600 + i, 0, straw_mats, cut=(0.15, 0.24)) for i in range(10)]
    litter = crops.straw_mat_mesh("litter", 900, straw_mats, size=W * 8, pieces=2600)
    neutral()
    rng = np.random.default_rng(5)
    # the grass cells, stood up to scale in a row
    xyz, var, rot, scl = [], [], [], []
    for c in range(4):
        n = 7
        xyz.append(np.c_[rng.uniform(0.1, W - 0.1, n) + c * W, rng.uniform(-0.2, 0.2, n), np.zeros(n)])
        var.append(rng.integers(0, 10, n))
        rot.append(np.c_[np.zeros(n), np.zeros(n), rng.uniform(0, 6.3, n)])
        scl.append(rng.uniform(0.85, 1.15, n))
    instances("Grass", grass, np.concatenate(xyz), np.concatenate(var), np.concatenate(rot), np.concatenate(scl))
    # the stub cells: the same width, but only HS tall, so they are drawn in their own row far from the grass and stretched
    def shoot(name, cx, height, cells):
        cd = bpy.data.cameras.new(name)
        cd.type = "ORTHO"
        cd.sensor_fit = "HORIZONTAL"
        cd.ortho_scale = W * cells
        cam = bpy.data.objects.new(name, cd)
        cam.location = (cx, -10, height / 2)
        cam.rotation_euler = (math.pi / 2, 0, 0)
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.render.film_transparent = True
        sc.render.image_settings.color_mode = "RGBA"
        sc.render.resolution_x = 2048
        sc.render.resolution_y = round(2048 * height / (W * cells))
        sc.render.filepath = os.path.join(a.out, name + ".png")
        bpy.ops.render.render(write_still=True)
    shoot("grass", W * 2, HG, 4)
    grass_ob = bpy.data.objects["Grass"]
    grass_ob.hide_render = True
    xyz, var, rot, scl = [], [], [], []
    n = 90
    xyz.append(np.c_[rng.uniform(0.02, W * 4 - 0.02, n), rng.uniform(-0.25, 0.25, n), np.zeros(n)])
    var.append(rng.integers(0, 10, n))
    rot.append(np.c_[rng.normal(0, 0.05, n), rng.normal(0, 0.05, n), rng.uniform(0, 6.3, n)])
    scl.append(np.ones(n))
    instances("Stubs", stubs, np.concatenate(xyz), np.concatenate(var), np.concatenate(rot), np.concatenate(scl))
    lit = bpy.data.objects.new("Litter", litter)
    lit.location = (W * 2, 0, 0.0)
    sc.collection.objects.link(lit)
    shoot("stubs", W * 2, HS, 4)
    print("ATLAS done")

if a.tile:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    setup_cycles(sc, a.samples)
    white_sky(sc)
    ROWS = 24
    T = crops.ROW * ROWS
    mats = crops.materials("Straw", occlusion=0.0)
    stubs = [crops.plant_mesh(f"s{i}", 700 + i, 0, mats, cut=(0.15, 0.24)) for i in range(24)]
    # chopped straw, wrapped round the tile: its pieces repeat at the tile's edges
    pieces = [crops.straw_mat_mesh(f"m{i}", 950 + i, mats, size=0.9, pieces=320) for i in range(8)]
    neutral()
    rng = np.random.default_rng(41)
    pts = []
    for i in range(ROWS):
        y = rng.uniform(0, crops.PLANT_GAP)
        while y < T - crops.PLANT_GAP * 0.4:
            pts.append(((i + 0.5) * crops.ROW + rng.normal(0, 0.009), y))
            y += rng.gamma(4.0, crops.PLANT_GAP / 4.0)
    pts = np.array(pts)
    n = len(pts)
    var0 = rng.integers(0, len(stubs), n)
    rot0 = np.c_[rng.normal(0, 0.06, n), rng.normal(0, 0.06, n), rng.uniform(0, 6.3, n)]
    gx, gy = np.meshgrid(np.arange(0, T, 0.55), np.arange(0, T, 0.55))
    mp = np.c_[gx.ravel() + rng.uniform(-0.2, 0.2, gx.size), gy.ravel() + rng.uniform(-0.2, 0.2, gx.size)]
    # the straw lies denser in loose drifts, thinner elsewhere: the spreader doesn't lay it evenly
    drift = 0.5 + 0.5 * np.sin(mp[:, 0] * 2 * math.pi / T * 2 + 0.7) * np.sin(mp[:, 1] * 2 * math.pi / T * 3 + 2.1)
    mp = mp[rng.random(len(mp)) < 0.35 + 0.65 * drift]
    m = len(mp)
    varm = rng.integers(0, len(pieces), m)
    rotm = np.c_[np.zeros(m), np.zeros(m), rng.uniform(0, 6.3, m)]
    xyz, var, rot, xym, vm, rm = [], [], [], [], [], []
    for dx in (-T, 0, T):
        for dy in (-T, 0, T):
            xyz.append(np.c_[pts[:, 0] + dx, pts[:, 1] + dy, np.zeros(n)])
            var.append(var0)
            rot.append(rot0)
            xym.append(np.c_[mp[:, 0] + dx, mp[:, 1] + dy, np.zeros(m)])
            vm.append(varm)
            rm.append(rotm)
    instances("Stubs", stubs, np.concatenate(xyz), np.concatenate(var), np.concatenate(rot), np.ones(n * 9))
    instances("Straws", pieces, np.concatenate(xym), np.concatenate(vm), np.concatenate(rm), np.ones(m * 9))
    # scanned soil, exactly one repeat per tile, so it repeats with the tile
    from core import TEX
    soil = bpy.data.materials.new("TileSoil")
    soil.use_nodes = True
    nt = soil.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp_ = nt.nodes.new("ShaderNodeMapping")
    mp_.inputs["Scale"].default_value = (1 / T, 1 / T, 1)
    nt.links.new(tc.outputs["Object"], mp_.inputs["Vector"])
    img = nt.nodes.new("ShaderNodeTexImage")
    img.image = bpy.data.images.load(os.path.join(TEX, "brown_mud_dry", "2k", "diff.jpg"))
    nt.links.new(mp_.outputs[0], img.inputs["Vector"])
    nt.links.new(img.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
    nt.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    pl = bpy.context.object
    pl.scale = (T * 8, T * 8, 1)
    bpy.ops.object.transform_apply(scale=True)
    pl.data.materials.append(soil)
    res_y = round(a.size * math.sin(math.radians(35.0)))
    el = math.asin(res_y / a.size)
    cd = bpy.data.cameras.new("Tile")
    cd.type = "ORTHO"
    cd.sensor_fit = "HORIZONTAL"
    cd.ortho_scale = T
    cam = bpy.data.objects.new("Tile", cd)
    D = 30.0
    cam.location = (T / 2, T / 2 - D * math.cos(el), D * math.sin(el))
    cam.rotation_euler = (math.pi / 2 - el, 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = a.size, res_y
    sc.render.image_settings.color_mode = "RGB"
    sc.render.filepath = os.path.join(a.out, "stubble.png")
    bpy.ops.render.render(write_still=True)
    print(f"TILE done {T:.3f} m, {n} plants, {m} straw mats")
