"""A seamless tile of the crop as a drone sees it, from the film's real wheat plants, for the field's shader
(src/farm/WheatCanopy.tsx). The camera looks down at --elev degrees, with no perspective, and the frame is
exactly one tile of ground: a plant's position along the view repeats with the tile,
so the image repeats too, and what stands above the ground leans into the next tile, as it should.
Three images, all of one 24-row tile:
  colour  the plants under an even white sky: their colour with all the real darkening between them
  normal  which way the surface faces at each pixel
  height  how high it stands
Plants wrap round the tile's edges, so it repeats without a seam.

    blender -b --factory-startup --python tools/crop/canopy.py -- --out DIR [--size 2048] [--samples 32]
"""
import argparse, math, os, sys

FILM = os.path.expanduser("~/Projects/sanaw-farm-film/blender/lib")
sys.path.insert(0, FILM)
import bpy
import numpy as np

import crops, mat

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--size", type=int, default=2048)
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--elev", type=float, default=35.0)
a = ap.parse_args(argv)
os.makedirs(a.out, exist_ok=True)

ROWS = 24
T = crops.ROW * ROWS  # metres
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# plants on periodic drilled rows
rng = np.random.default_rng(41)
pts = []
for i in range(ROWS):
    y = rng.uniform(0, crops.PLANT_GAP)
    gaps = []
    while y < T - crops.PLANT_GAP * 0.4:
        gaps.append(y)
        y += rng.gamma(4.0, crops.PLANT_GAP / 4.0)
    for g in gaps:
        pts.append(((i + 0.5) * crops.ROW + rng.normal(0, 0.009), g))
pts = np.array(pts)
n = len(pts)
variant = rng.integers(0, crops.VARIANTS, n)
yaw = rng.uniform(0, 2 * math.pi, n)
tilt = rng.normal(0, 0.05, (n, 2)) + np.array([0.07, 0.03])
scale = np.clip(rng.normal(1.0, 0.05, n), 0.85, 1.15)
xyz, var, rot, scl = [], [], [], []
for dx in (-T, 0, T):
    for dy in (-2 * T, -T, 0, T, 2 * T):
        xyz.append(np.c_[pts[:, 0] + dx, pts[:, 1] + dy, np.zeros(n)])
        var.append(variant)
        rot.append(np.c_[tilt[:, 0], tilt[:, 1], yaw])
        scl.append(scale)
coll = crops.variant_collection("Crop_v", "wheat")
tree = crops.scatter_tree("Crop_gn", coll)
crops.points_object("Crop", np.concatenate(xyz), np.concatenate(var), np.concatenate(rot), np.concatenate(scl), tree)
print(f"TILE {T:.3f} m, {n} plants ({n / T / T:.0f} per m2)")
# the plants' per-instance tint and their field-wide colour patches aren't periodic: the tile does without
# (each tiller keeps its own tint, which repeats with it; the field's shader adds the large-scale variation)
for m_ in bpy.data.materials:
    if not m_.name.startswith("Wheat"):
        continue
    for nd in m_.node_tree.nodes:
        if nd.type == "MAP_RANGE":
            nd.inputs["To Min"].default_value = nd.inputs["To Max"].default_value = 1.0

# the soil between the rows
bpy.ops.mesh.primitive_plane_add(size=40, location=(T / 2, T / 2, 0))
soil = bpy.data.materials.new("Soil")
soil.use_nodes = True
soil.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*mat.srgb((0.30, 0.25, 0.18)), 1)
soil.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
bpy.context.object.data.materials.append(soil)

cd = bpy.data.cameras.new("Top")
cd.type = "ORTHO"
cd.ortho_scale = T
cam = bpy.data.objects.new("Top", cd)
# the frame is exactly one tile of ground: as wide as T, and T * sin(elev) tall in square pixels, so the
# angle is taken from a whole number of rows
res_y = round(a.size * math.sin(math.radians(a.elev)))
el = math.asin(res_y / a.size)
D = 30.0
cam.location = (T / 2, T / 2 - D * math.cos(el), D * math.sin(el))
cam.rotation_euler = (math.pi / 2 - el, 0, 0)
sc.collection.objects.link(cam)
sc.camera = cam
cd.sensor_fit = "HORIZONTAL"

w = bpy.data.worlds.new("White")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
sc.world = w

sc.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
sc.cycles.device = "GPU"
sc.render.resolution_x, sc.render.resolution_y = a.size, res_y
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.render.image_settings.color_depth = "8"
sc.cycles.max_bounces = 5
sc.cycles.diffuse_bounces = 4
sc.cycles.transmission_bounces = 3
sc.cycles.glossy_bounces = 1


def shot(name, samples, denoise):
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    sc.render.filepath = os.path.join(a.out, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("SHOT", name)


# colour: display-referred, as a picture of the crop under an even sky
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
shot("colour", a.samples, False)


def emit(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs["Surface"])
    build(nt, e)
    return m


def normal_nodes(nt, e):
    g = nt.nodes.new("ShaderNodeNewGeometry")
    v = nt.nodes.new("ShaderNodeVectorMath")
    v.operation = "MULTIPLY_ADD"
    v.inputs[1].default_value = (0.5, 0.5, 0.5)
    v.inputs[2].default_value = (0.5, 0.5, 0.5)
    nt.links.new(g.outputs["Normal"], v.inputs[0])
    nt.links.new(v.outputs[0], e.inputs["Color"])


HMAX = 1.25


def height_nodes(nt, e):
    g = nt.nodes.new("ShaderNodeNewGeometry")
    s = nt.nodes.new("ShaderNodeSeparateXYZ")
    d = nt.nodes.new("ShaderNodeMath")
    d.operation = "DIVIDE"
    d.inputs[1].default_value = HMAX
    nt.links.new(g.outputs["Position"], s.inputs[0])
    nt.links.new(s.outputs["Z"], d.inputs[0])
    nt.links.new(d.outputs[0], e.inputs["Color"])


# data, not a picture: written straight, with no display curve
sc.view_settings.view_transform = "Raw"
vl = sc.view_layers[0]
for name, build in (("normal", normal_nodes), ("height", height_nodes)):
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.0
    vl.material_override = emit(name, build)
    shot(name, 8, False)
print(f"DONE hmax {HMAX} elev {a.elev}")
