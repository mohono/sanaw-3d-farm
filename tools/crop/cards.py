"""Side views of the film's real wheat plants, for the crossed cards at the field's edges and near the camera
(src/land/Wheat.tsx). Four different bunches, side by side on a transparent background, under an even
white sky, so they carry their own darkening between the stems but no direction of light.

    blender -b --factory-startup --python tools/crop/cards.py -- --out DIR [--cell 768] [--samples 48]
"""
import argparse, math, os, sys

sys.path.insert(0, os.path.expanduser("~/Projects/sanaw-farm-film/blender/lib"))
import bpy
import numpy as np

import crops

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--cell", type=int, default=768)
ap.add_argument("--samples", type=int, default=48)
a = ap.parse_args(argv)
os.makedirs(a.out, exist_ok=True)

# one cell of the card, in metres: as wide as the cards are drawn, and as tall as the tallest ear
W, H = 1.2, 1.15
CELLS = 4
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

rng = np.random.default_rng(77)
xyz, var, rot, scl = [], [], [], []
for c in range(CELLS):
    # several rows' depth of plants: from the side, a crop reads as even because rows stand behind each other
    n = 70
    x = rng.uniform(-0.5, 0.5, n) + (c + 0.5) * W
    y = rng.uniform(-0.3, 0.3, n)
    xyz.append(np.c_[x, y, np.zeros(n)])
    var.append(rng.integers(0, crops.VARIANTS, n))
    rot.append(np.c_[rng.normal(0.02, 0.05, n), rng.normal(0, 0.05, n), rng.uniform(0, 2 * math.pi, n)])
    scl.append(np.clip(rng.normal(1.0, 0.05, n), 0.85, 1.12))
coll = crops.variant_collection("Card_v", "wheat")
tree = crops.scatter_tree("Card_gn", coll)
crops.points_object("Cards", np.concatenate(xyz), np.concatenate(var), np.concatenate(rot), np.concatenate(scl), tree)
for m_ in bpy.data.materials:
    if m_.name.startswith("Wheat"):
        for nd in m_.node_tree.nodes:
            if nd.type == "MAP_RANGE":
                nd.inputs["To Min"].default_value = nd.inputs["To Max"].default_value = 1.0

cd = bpy.data.cameras.new("Side")
cd.type = "ORTHO"
cd.sensor_fit = "HORIZONTAL"
cd.ortho_scale = W * CELLS
cam = bpy.data.objects.new("Side", cd)
cam.location = (W * CELLS / 2, -10, H / 2)
cam.rotation_euler = (math.pi / 2, 0, 0)
sc.collection.objects.link(cam)
sc.camera = cam

w = bpy.data.worlds.new("White")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
sc.world = w

sc.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
sc.cycles.device = "GPU"
sc.cycles.samples = a.samples
sc.cycles.use_denoising = False
sc.render.film_transparent = True
sc.render.resolution_x = a.cell * CELLS
sc.render.resolution_y = round(a.cell * H / W)
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.render.image_settings.color_depth = "8"
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
sc.render.filepath = os.path.join(a.out, "cards.png")
bpy.ops.render.render(write_still=True)
print("DONE", sc.render.resolution_x, sc.render.resolution_y)
