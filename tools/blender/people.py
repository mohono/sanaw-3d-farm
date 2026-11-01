"""Farm workers from MPFB (CC0 assets) and CMU motion capture.

Writes two kinds of file:
  people.glb        every worker pose, one node per body region (variant__pose__region), for src/real/people.ts to colour
                    with each staff look; COLOR_0.r carries shading (contact darkening and the cloth's folds)
  walker_<v>.glb    a skinned figure with its walk and work clips, for the few people who really move about

usage: blender -b -P people.py -- <out dir> <mocap dir>
"""
import math, os, sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
import lib
from bl_ext.user_default.mpfb.services import humanservice, locationservice, targetservice

H = humanservice.HumanService
DATA = locationservice.LocationService.get_user_data()
out, mocap = lib.argv_after_dashes()[:2]

NECK = 1.5  # the runtime's neck pivot height (src/kit/people.ts)
# farm frame: x forward, y up, z across. MPFB faces -Y with Z up.
S = 1.055  # set per body: the runtime's figures, hats and neck pivot expect a person about 1.74 m tall
TO_FARM = Matrix(((0, -S, 0, 0), (0, 0, S, 0), (-S, 0, 0, 0), (0, 0, 0, 1)))
FROM_FARM = TO_FARM.inverted()
TARGET_HEIGHT = 1.74
Z0 = 0.0


def set_scale(raw_top, raw_bottom):
    """Stand the figure on y=0 at the runtime's height. Its bones and mesh stay together at MPFB's own origin."""
    global S, Z0, TO_FARM, FROM_FARM
    S = TARGET_HEIGHT / (raw_top - raw_bottom)
    Z0 = raw_bottom
    TO_FARM = Matrix(((0, -S, 0, 0), (0, 0, S, -S * raw_bottom), (-S, 0, 0, 0), (0, 0, 0, 1)))
    FROM_FARM = TO_FARM.inverted()

# the runtime's own arm poses (src/kit/people.ts), shoulder, elbow, hand, for each arm (s=+1 on +z)
def arm_points(pose, s):
    sh = (0, 1.42, s * 0.2)
    right = s > 0
    if pose == "hips":
        return sh, (-0.1, 1.18, s * 0.36), (0.0, 0.98, s * 0.19)
    if pose == "tablet":
        return sh, (0.06, 1.16, s * 0.23), (0.3, 1.13, s * 0.11)
    if pose == "cross":
        return sh, (0.12, 1.2, s * 0.21), (0.17, 1.28, -s * 0.08)
    if pose == "phone":
        return (sh, (0.06, 1.24, s * 0.3), (0.04, 1.6, s * 0.13)) if right else (sh, (0.02, 1.13, s * 0.24), (0.05, 0.88, s * 0.23))
    if pose == "point":
        return (sh, (0.26, 1.42, s * 0.3), (0.55, 1.46, s * 0.38)) if right else (sh, (0.02, 1.13, s * 0.24), (0.05, 0.88, s * 0.23))
    return sh, (0.02, 1.13, s * 0.24), (0.05, 0.88, s * 0.23)


POSES = ("down", "hips", "tablet", "phone", "cross", "point")
VARIANTS = {
    "m": dict(gender=1.0, age=0.42, muscle=0.58, weight=0.52, height=0.52, clothes=["male_worksuit01"], shoes="shoes01", hair="short02"),
    "f": dict(gender=0.0, age=0.38, muscle=0.5, weight=0.46, height=0.6, clothes=["female_casualsuit01"], shoes="shoes02", hair="ponytail01"),
}
BUDGET = dict(skin=500, head=800, hair=500, shirt=1300, vest=500, band=120, trousers=1000, boots=280)


def character(v):
    macro = targetservice.TargetService.get_default_macro_info_dict()
    macro.update(gender=v["gender"], age=v["age"], muscle=v["muscle"], weight=v["weight"], height=v["height"])
    macro["race"] = dict(asian=0.1, caucasian=0.8, african=0.1)
    base = H.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=False, scale=0.1, macro_detail_dict=macro)
    rig = H.add_builtin_rig(base, "cmu_mb", import_weights=True)
    items = {"base": base}
    for name in v["clothes"]:
        items[name] = H.add_mhclo_asset(os.path.join(DATA, "clothes", name, name + ".mhclo"), base, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
    items["shoes"] = H.add_mhclo_asset(os.path.join(DATA, "clothes", v["shoes"], v["shoes"] + ".mhclo"), base, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
    items["hair"] = H.add_mhclo_asset(os.path.join(DATA, "hair", v["hair"], v["hair"] + ".mhclo"), base, asset_type="Hair", subdiv_levels=0, material_type="MAKESKIN")
    return rig, items


def evaluated_bm(ob):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(e.matrix_world)
    e.to_mesh_clear()
    bmesh.ops.triangulate(bm, faces=bm.faces)
    return bm


def classify(items):
    """Face regions from the rest pose. The same faces in any pose keep them."""
    regions = {}
    for key, ob in items.items():
        bm = evaluated_bm(ob)
        bm.faces.ensure_lookup_table()
        deform = bm.verts.layers.deform.active
        arm = {ob.vertex_groups[n].index for n in ("LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftShoulder", "RightShoulder") if n in ob.vertex_groups}
        reg = []
        for f in bm.faces:
            c = f.calc_center_median()
            y = (c.z - Z0) * S
            if key == "hair":
                reg.append("hair")
            elif key == "shoes":
                reg.append("boots")
            elif key == "base":
                reg.append("head" if y > NECK + 0.005 else "skin")
            elif y < 1.0:
                reg.append("trousers")
            else:
                # how much of this face moves with the arm: sleeves stay the shirt's colour
                w = 0.0
                if deform:
                    for v in f.verts:
                        w = max(w, sum(val for g, val in v[deform].items() if g in arm))
                if w < 0.5 and y < 1.46:
                    # a hi-vis vest over the torso, its two reflective bands
                    reg.append("band" if (1.09 < y < 1.135 or 1.25 < y < 1.295) else "vest")
                else:
                    reg.append("shirt")
        regions[key] = reg
        bm.free()
    return regions


def measure(items):
    """Soles to crown. Clothing masks hide the body's lower half, so the soles come from the shoes."""
    dg = bpy.context.evaluated_depsgraph_get()
    zs = lambda ob: [(ob.matrix_world @ w.co).z for w in ob.evaluated_get(dg).to_mesh().vertices]
    set_scale(max(zs(items["base"])), min(zs(items["shoes"])))


def align(rig, name, direction):
    """Turn a bone so it points along a world direction, leaving its head where it is."""
    pb = rig.pose.bones[name]
    bpy.context.view_layer.update()
    m = rig.matrix_world.to_3x3().inverted() @ Vector(direction).normalized()
    cur = pb.matrix.to_3x3() @ Vector((0, 1, 0))
    q = cur.rotation_difference(m)
    loc = pb.matrix.translation.copy()
    mat = q.to_matrix().to_4x4() @ pb.matrix.to_3x3().to_4x4()
    mat.translation = loc
    pb.matrix = mat


def clear_pose(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()
        pb.scale = Vector((1, 1, 1))


def set_static_pose(rig, pose):
    clear_pose(rig)
    for s, side in ((-1, "Left"), (1, "Right")):
        # our +z is the worker's own right when facing +x; MPFB's -X is its right
        shoulder, elbow, hand = (Vector(p) for p in arm_points(pose, s))
        upper = (FROM_FARM.to_3x3() @ (elbow - shoulder)).normalized()
        fore = (FROM_FARM.to_3x3() @ (hand - elbow)).normalized()
        align(rig, f"{side}Arm", upper)
        align(rig, f"{side}ForeArm", fore)


def region_meshes(items, regions, prefix, farm=True):
    """The posed figure as one object per region, in the farm's frame. Keeps only what clothing doesn't hide."""
    by = {}
    for key, ob in items.items():
        bm = evaluated_bm(ob)
        bm.faces.ensure_lookup_table()
        if len(bm.faces) != len(regions[key]):
            raise RuntimeError(f"{key}: {len(bm.faces)} faces in pose, {len(regions[key])} at rest")
        for f, r in zip(bm.faces, regions[key]):
            by.setdefault(r, []).append([v.co.copy() for v in f.verts])
        bm.free()
    obs = []
    for r, tris in by.items():
        bm = bmesh.new()
        for t in tris:
            vs = [bm.verts.new((TO_FARM @ p) if farm else p) for p in t]
            try:
                bm.faces.new(vs)
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if r in ("vest", "band", "shirt", "trousers", "hair") and False else None
        ob = lib.to_object(f"{prefix}__{r}", bm)
        bm.free()
        target = BUDGET[r]
        n = len(ob.data.polygons)
        if n > target:
            m = ob.modifiers.new("dec", "DECIMATE")
            m.ratio = target / n
            lib.apply_modifiers(ob)
        lib.sharpen(ob, 60)
        obs.append(ob)
    return obs


def hats(prefix, head_top):
    """A cap and a hard hat, in the farm's frame, on this head."""
    out_ = []
    top = head_top
    M = lib.Model("hats")
    rings = []
    for y, r in ((top - 0.085, 0.102), (top - 0.05, 0.1), (top - 0.018, 0.08), (top + 0.006, 0.045), (top + 0.012, 0.012)):
        rings.append([(0.008 + r * 1.06 * math.cos(2 * math.pi * k / 16), y, r * 0.96 * math.sin(2 * math.pi * k / 16)) for k in range(16)])
    M.loft("cap", rings)
    M.loft("cap", [[(0.09 + 0.08 * t, top - 0.083 - 0.012 * t, 0.075 * math.cos(t * 1.3) * s) for t in (0, 0.5, 1.0) for s in (1,)] + [(0.09 + 0.08 * t, top - 0.083 - 0.012 * t, -0.075 * math.cos(t * 1.3)) for t in (1.0, 0.5, 0)], [(0.09 + 0.08 * t, top - 0.077 - 0.012 * t, 0.075 * math.cos(t * 1.3)) for t in (0, 0.5, 1.0)] + [(0.09 + 0.08 * t, top - 0.077 - 0.012 * t, -0.075 * math.cos(t * 1.3)) for t in (1.0, 0.5, 0)]], soft=False)
    rings = []
    for y, r in ((top - 0.072, 0.135), (top - 0.066, 0.132), (top - 0.056, 0.108), (top - 0.02, 0.1), (top + 0.015, 0.078), (top + 0.034, 0.04), (top + 0.04, 0.008)):
        rings.append([(0.006 + r * 1.08 * math.cos(2 * math.pi * k / 20), y, r * 0.96 * math.sin(2 * math.pi * k / 20)) for k in range(20)])
    M.loft("hard", rings)
    M.box("hard", -0.02, 0.1, top + 0.03, top + 0.052, -0.016, 0.016)
    obs = M.finish(bevel_width=0.003)
    for o in obs:
        o.name = f"{prefix}__{o.name}"
    return obs


def setup_retarget(rig, bvh_file):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.import_anim.bvh(filepath=os.path.join(mocap, bvh_file), global_scale=0.056, rotate_mode="NATIVE", axis_forward="-Z", axis_up="Y", update_scene_fps=False, update_scene_duration=False)
    src = bpy.context.selected_objects[0]
    return src


BONES = ["LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot", "LowerBack", "Spine", "Spine1", "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand", "LeftShoulder", "RightShoulder", "LeftToeBase", "RightToeBase"]


def source_dirs(src, frame):
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    d = {}
    for n in BONES:
        pb = src.pose.bones.get(n)
        if pb:
            d[n] = (src.matrix_world.to_3x3() @ (pb.tail - pb.head)).normalized()
    hips = src.pose.bones["Hips"]
    return d, src.matrix_world @ hips.head


def find_cycle(src, f0, f1, tmin, tmax):
    """Two frames a stride apart with the closest pose: one full gait cycle that loops."""
    frames = list(range(f0, f1, 2))
    dirs = {f: source_dirs(src, f)[0] for f in frames}
    best = (1e9, f0, f0 + tmin)
    for a in frames:
        for b in frames:
            if tmin <= b - a <= tmax:
                e = sum((dirs[a][n] - dirs[b][n]).length for n in dirs[a])
                if e < best[0]:
                    best = (e, a, b)
    return best


def retarget(rig, src, name, f0, f1, keys):
    """Key the rig from the capture, in place: each bone turned to the direction the performer's took, the performer
    first turned to face the rig's forward (-Y). The last key repeats the first, so the clip loops."""
    h_rest = rig.pose.bones["Hips"].bone.head_local.copy()
    hip_a = source_dirs(src, f0)[1]
    hip_b = source_dirs(src, f1)[1]
    travel = Vector((hip_b.x - hip_a.x, hip_b.y - hip_a.y, 0))
    yaw = Vector((0, -1, 0)).to_2d().angle_signed(travel.to_2d(), 0.0)
    turn = Matrix.Rotation(yaw, 3, "Z")
    # performer's hip height against this body's hip height above its soles
    stand = h_rest.z - Z0
    avg = sum(source_dirs(src, f0 + (f1 - f0) * i // 8)[1].z for i in range(8)) / 8
    k_h = stand / max(0.1, avg)
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    ordered = ["LowerBack", "Spine", "Spine1", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
    for k in range(keys + 1):
        f = f0 + (f1 - f0) * (k % keys) // keys
        d, hip = source_dirs(src, f)
        clear_pose(rig)
        hips = rig.pose.bones["Hips"]
        # the hips' rise and fall through the stride, and their small sway across it; the travel comes from the path
        side = turn @ (hip - hip_a - travel * ((k % keys) / keys))
        m = hips.matrix.copy()
        m.translation = m.translation + Vector((side.x * k_h, 0, hip.z * k_h - stand))
        hips.matrix = m
        for n in ordered:
            if n in d and n in rig.pose.bones:
                align(rig, n, turn @ d[n])
        bpy.context.view_layer.update()
        for pb in rig.pose.bones:
            if pb.name == "Hips":
                pb.keyframe_insert("location", frame=k + 1, group=pb.name)
            pb.keyframe_insert("rotation_quaternion", frame=k + 1, group=pb.name)
    rig.animation_data.action = None
    return act, travel.length * k_h


def bake_folds(ob):
    """Shading in the colour attribute: contact darkening. Called on region objects together."""


results = {}
all_static = []
for vname, v in VARIANTS.items():
    lib.reset()
    rig, items = character(v)
    bpy.context.view_layer.update()
    clear_pose(rig)
    bpy.context.view_layer.update()
    measure(items)
    regions = classify(items)
    print(f"[people] {vname}: regions " + ", ".join(f"{k}={len(r)}" for k, r in regions.items()), flush=True)
    keep = []
    # the static poses
    for pose in POSES:
        set_static_pose(rig, pose)
        obs = region_meshes(items, regions, f"{vname}__{pose}")
        lib.bake_occlusion(obs, rays=14, reach=0.45)
        keep.extend(obs)
    clear_pose(rig)
    bpy.context.view_layer.update()
    head_top = TARGET_HEIGHT
    hat_obs = hats(vname, head_top)
    lib.bake_occlusion(hat_obs, ground=False, rays=8, reach=0.2)
    keep.extend(hat_obs)
    path = os.path.join(out, f"people_{vname}.glb")
    lib.export_glb(path, keep)
    print(f"[people] {vname}: {lib.tris(keep)} tris across {len(keep)} nodes; one figure {lib.tris([o for o in keep if o.name.startswith(vname + '__down__')])}; head top {head_top:.3f}", flush=True)


# ---- the few who really walk: one skinned figure with its clips ----------------------------------
def bake_walker(vname, v, look):
    lib.reset()
    rig, items = character(v)
    bpy.context.view_layer.update()
    clear_pose(rig)
    bpy.context.view_layer.update()
    measure(items)
    regions = classify(items)

    # paint each piece's regions straight into its vertex colour: this figure keeps one look
    def rgb(hexcode):
        h = hexcode.lstrip("#")
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

    palette = {k: rgb(x) for k, x in look.items()}
    keep = []
    for key, ob in items.items():
        me = ob.data
        # apply the clothing's mask, thin the mesh, keep its weights and the armature
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        if ob.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(ob.modifiers):
            if m.type == "MASK":
                bpy.ops.object.modifier_apply(modifier=m.name)
        ob.select_set(True)
        budget = {"base": 1500, "hair": 500, "shoes": 300}.get(key, 2400)
        n = len(ob.data.polygons)
        dec = ob.modifiers.new("dec", "DECIMATE")
        dec.ratio = min(1.0, budget / max(1, n * 2))
        arm = next((m for m in ob.modifiers if m.type == "ARMATURE"), None)
        if arm:
            ob.modifiers.move(ob.modifiers.find("dec"), 0)
        bpy.ops.object.modifier_apply(modifier="dec")
        keep.append((key, ob))
    # colour: by the face's region class, from rest position (recomputed after thinning)
    for key, ob in keep:
        me = ob.data
        attr = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        me.color_attributes.active_color = attr
        vals = [0.0] * (len(me.vertices) * 4)
        arm_groups = {ob.vertex_groups[n].index for n in ("LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftShoulder", "RightShoulder") if n in ob.vertex_groups}
        for w in me.vertices:
            y = ((ob.matrix_world @ w.co).z - Z0) * S
            if key == "hair":
                c = palette["hair"]
            elif key == "shoes":
                c = palette["boots"]
            elif key == "base":
                c = palette["skin"]
            elif y < 1.0:
                c = palette["trousers"]
            else:
                a = sum(g.weight for g in w.groups if g.group in arm_groups)
                c = palette["vest"] if (a < 0.5 and y < 1.46) else palette["shirt"]
                if a < 0.5 and (1.09 < y < 1.135 or 1.25 < y < 1.295):
                    c = palette["band"]
            i = w.index * 4
            vals[i:i + 4] = [c[0], c[1], c[2], 1.0]
        attr.data.foreach_set("color", vals)
        me.materials.clear()

    src = setup_retarget(rig, "02_01.bvh")
    # one clean gait cycle, in place: the walker's path supplies the travel
    e, a, b = find_cycle(src, 30, 330, 90, 170)
    print(f"[walker] {vname}: gait cycle frames {a}-{b}, mismatch {e:.2f}", flush=True)
    # 33 keys at 30 frames a second: one 1.1 s stride, as captured (132 frames at 120 fps)
    bpy.context.scene.render.fps = 30
    walk, stride = retarget(rig, src, "walk", a, b, 33)
    # a second clip: standing, shifting weight, from the capture's quiet start isn't available here, so a slow idle by hand
    bpy.data.objects.remove(src, do_unlink=True)
    clear_pose(rig)
    idle = bpy.data.actions.new("idle")
    rig.animation_data.action = idle
    for k, sway in enumerate((0, 1, 0, -1, 0)):
        set_static_pose(rig, "down")
        rig.pose.bones["Spine"].rotation_quaternion = Euler((0, 0.015 * sway, 0.03 * sway)).to_quaternion()
        rig.pose.bones["Head"].rotation_quaternion = Euler((0, 0, 0.2 * sway)).to_quaternion()
        bpy.context.view_layer.update()
        for pb in rig.pose.bones:
            pb.keyframe_insert("rotation_quaternion", frame=1 + k * 36, group=pb.name)
    rig.animation_data.action = None
    # hand the clips to the exporter as NLA tracks
    rig.animation_data_create()
    for act in (walk, idle):
        tr = rig.animation_data.nla_tracks.new()
        tr.name = act.name
        st = tr.strips.new(act.name, 1, act)
        st.name = act.name
    # stand the whole figure on the ground at the runtime's height: soles at zero
    rig.scale = (S, S, S)
    rig.location = (0, 0, -S * Z0)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for key, ob in keep:
        ob.select_set(True)
    path = os.path.join(out, f"walker_{vname}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_materials="NONE", export_animations=True, export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=False, export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True, export_force_sampling=True, export_frame_step=1, export_def_bones=False, export_rest_position_armature=False, export_texcoords=False)
    # the walk's pace, so feet don't slide: the body's stride (at its final scale) over the clip's length
    secs = 33 / 30
    print(f"[walker] {vname}: {lib.tris([o for _, o in keep])} tris, clip {secs:.3f}s, stride {stride * S:.2f} m, {stride * S / secs:.2f} m/s, scale {S:.3f}, capture frames {a}-{b}", flush=True)


W_LOOK = dict(skin="#b07f5e", hair="#17120e", boots="#2c241d", shirt="#2f5f5c", trousers="#30343a", vest="#d7e22b", band="#d9dad5")
bake_walker("m", VARIANTS["m"], W_LOOK)
bake_walker("f", VARIANTS["f"], dict(W_LOOK, skin="#c39474", shirt="#e7e3d6", trousers="#3b4048"))
