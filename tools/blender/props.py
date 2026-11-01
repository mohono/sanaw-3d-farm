"""Scanned props (Poly Haven, CC0), thinned and with smaller textures for the web. One GLB each, standing on y=0, centred.
usage: blender -b -P props.py -- <src dir> <out dir>
"""
import json, os, sys, time

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import lib

src, out = lib.argv_after_dashes()[:2]
os.makedirs(out, exist_ok=True)
# target triangles, texture size
BUDGET = {
    "old_tyre": (900, 512), "Barrel_01": (700, 512), "barrel_03": (700, 512), "wooden_crate_01": (500, 512), "plastic_crate_01": (900, 512),
    "propane_tank": (700, 512), "metal_jerrycan_green": (600, 256), "metal_trash_can": (900, 512), "cement_bag": (500, 512), "compost_bags": (1200, 512),
    "concrete_road_barrier": (400, 512), "wooden_ladder": (700, 512), "trashbag": (500, 256), "shrub_01": (2500, 512), "shrub_03": (2500, 512), "weed_plant_02": (1200, 256),
}
for name, (budget, tex) in BUDGET.items():
    t0 = time.time()
    lib.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, name, name + ".gltf"))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.parent = None
    n0 = len(ob.data.polygons)
    ob.data.calc_loop_triangles()
    tris = len(ob.data.loop_triangles)
    if tris > budget:
        m = ob.modifiers.new("dec", "DECIMATE")
        m.ratio = budget / tris
        lib.apply_modifiers(ob)
    # stand it on the ground, centred
    vs = [v.co for v in ob.data.vertices]
    cx, cy = (min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    z0 = min(v.z for v in vs)
    for v in ob.data.vertices:
        v.co -= Vector((cx, cy, z0))
    size = [max(getattr(v.co, a) for v in ob.data.vertices) - min(getattr(v.co, a) for v in ob.data.vertices) for a in "xyz"]
    for img in list(bpy.data.images):
        # subsurface maps don't export, and a reference to one breaks the file; the web material doesn't use them anyway
        if "sss" in img.name.lower():
            bpy.data.images.remove(img)
        elif img.size[0] > tex:
            img.scale(tex, tex)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + ".glb"), export_format="GLB", use_selection=False, export_yup=True, export_image_format="WEBP", export_image_quality=78, export_animations=False, export_morph=False, export_skins=False, export_tangents=False)
    ob.data.calc_loop_triangles()
    print(f"[props] {name}: {tris}->{len(ob.data.loop_triangles)} tris, {[round(s, 2) for s in size]} m, {len(ob.data.materials)} mats, {os.path.getsize(os.path.join(out, name + '.glb')) // 1024} KB, {time.time() - t0:.1f}s", flush=True)

# the apple: only its shape, at unit radius, for the instanced fruit (colour per instance)
lib.reset()
bpy.ops.import_scene.gltf(filepath=os.path.join(src, "food_apple_01", "food_apple_01.gltf"))
ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
ob = ms[0]
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ob.parent = None
ob.data.calc_loop_triangles()
n = len(ob.data.loop_triangles)
d = ob.modifiers.new("dec", "DECIMATE")
d.ratio = 96 / n
lib.apply_modifiers(ob)
vs = [v.co for v in ob.data.vertices]
c = sum(vs, Vector()) / len(vs)
r = max((v - c).length for v in vs)
for v in ob.data.vertices:
    v.co = (v.co - c) / r
ob.name = "self"
ob.data.materials.clear()
bpy.ops.export_scene.gltf(filepath=os.path.join(out, "..", "machines", "apple.glb"), export_format="GLB", use_selection=False, export_yup=True, export_materials="NONE", export_animations=False)
print(f"[props] apple: {n}->{len(ob.data.polygons)} faces, unit radius", flush=True)
