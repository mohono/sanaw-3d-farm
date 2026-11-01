"""The row tractor, sculpted: curved hood, flared fenders, real lugged tyres, framed cab. Dimensions from src/farm/tractorModel.ts.

usage: blender -b -P tractor.py -- <out dir>
"""
import math, os, sys

sys.path.insert(0, os.path.dirname(__file__))
import lib
from lib import Model, superellipse, lug_tyre

out = lib.argv_after_dashes()[0]
lib.reset()
L, rear_r, rear_w, rear_z, front_r, front_w, front_z, hitch = 2.9, 0.95, 0.6, 0.98, 0.62, 0.42, 0.92, -1.25
M = Model("rowTractor")
P = "parts."
PAINT, ACCENT, CH, BLACK, STEEL, GLASS, ROOF, LAMP, TAIL, AMBER = (P + k for k in ("paint", "accent", "chassis", "black", "steel", "glass", "roof", "lamp", "tail", "amber"))

# ---- engine block and frame under the hood
M.box(CH, -0.85, L + 0.62, 0.56, 1.02, -0.36, 0.36)
M.box(CH, 0.9, L + 0.45, 1.0, 1.32, -0.33, 0.33)
for s in (-1, 1):  # cylinder-block ribs and the oil pan
    for x in (1.25, 1.65, 2.05, 2.45):
        M.box(BLACK, x, x + 0.24, 0.98, 1.26, s * 0.33, s * 0.375) if s > 0 else M.box(BLACK, x, x + 0.24, 0.98, 1.26, s * 0.375, s * 0.33)
M.box(BLACK, 1.1, 2.9, 0.46, 0.58, -0.28, 0.28)

# ---- the hood: one flowing skin from the cab to the nose
n = 28
rings = []
for x, top, bottom, half in ((0.86, 1.96, 1.2, 0.47), (1.25, 1.95, 1.2, 0.47), (1.8, 1.93, 1.2, 0.465), (2.4, 1.9, 1.2, 0.455), (2.95, 1.86, 1.2, 0.44), (3.35, 1.8, 1.21, 0.42), (3.55, 1.72, 1.25, 0.39), (3.65, 1.61, 1.3, 0.34)):
    rings.append(superellipse(0, (top + bottom) / 2, half, (top - bottom) / 2, n, 3.4, x=x))
# open bottom would show the inner shell; the frame below hides it, so the skin simply closes
M.loft(PAINT, rings, close_ends=True)
# the teal stripe wraps the hood's shoulder, proud of the skin by 2 mm
for s in (-1, 1):
    pts = []
    for x, half, y in ((0.95, 0.477, 1.68), (1.8, 0.472, 1.67), (2.4, 0.462, 1.655), (2.95, 0.447, 1.635), (3.35, 0.427, 1.595)):
        pts.append((x, y, s * half))
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        h = 0.03
        M.loft(ACCENT, [[(a[0], a[1] + h, a[2]), (a[0], a[1] - h, a[2]), (a[0], a[1] - h, a[2] - s * 0.012), (a[0], a[1] + h, a[2] - s * 0.012)], [(b[0], b[1] + h, b[2]), (b[0], b[1] - h, b[2]), (b[0], b[1] - h, b[2] - s * 0.012), (b[0], b[1] + h, b[2] - s * 0.012)]], soft=False)
# cooling louvres pressed into the hood's sides
for s in (-1, 1):
    for x in [1.4 + 0.17 * k for k in range(9)]:
        half = 0.477 if x < 2.2 else 0.462
        z0, z1 = sorted((s * (half - 0.008), s * (half + 0.003)))
        M.box(BLACK, x, x + 0.1, 1.3, 1.56, z0, z1)
# the grille: dark mesh set in the nose, its bars, and a pressed surround
g_rings = [superellipse(0, 1.47, 0.32, 0.2, 20, 3.0, x=3.635), superellipse(0, 1.47, 0.3, 0.18, 20, 3.0, x=3.665)]
M.loft(BLACK, g_rings, soft=False)
for k in range(7):
    y = 1.31 + k * 0.053
    M.box(CH, 3.662, 3.682, y, y + 0.02, -0.28, 0.28)
M.box(CH, 3.655, 3.685, 1.28, 1.66, -0.012, 0.012)
# the lights, set in the upper nose either side, and the small ones on the cab front
for s in (-1, 1):
    M.loft(BLACK, [superellipse(0, 1.585, 0.1, 0.05, 14, 2.6, x=3.52), superellipse(0, 1.585, 0.1, 0.05, 14, 2.6, x=3.62)], soft=False) if False else None
    M.tube(BLACK, (3.46, 1.66, s * 0.25), (3.56, 1.66, s * 0.25), 0.075, 14)
    M.tube(LAMP, (3.555, 1.66, s * 0.25), (3.575, 1.66, s * 0.25), 0.062, 14)
# the bonnet catch and a hood seam
M.box(CH, 0.93, 0.95, 1.2, 1.97, -0.46, 0.46)

# ---- front axle, its steering, the weights
M.box(CH, L - 0.3, L + 0.1, 0.5, 0.72, -0.34, 0.34)
M.tube(CH, (L - 0.1, 0.6, -front_z + 0.2), (L - 0.1, 0.6, front_z - 0.2), 0.07, 12)
for s in (-1, 1):
    M.tube(CH, (L, front_r - 0.1, s * (front_z - 0.26)), (L, front_r + 0.1, s * (front_z - 0.26)), 0.075, 12)
    M.tube(CH, (L, front_r, s * (front_z - 0.26)), (L, front_r, s * (front_z - 0.16)), 0.09, 14)
    # mudguard over the front tyre, on its stay
    arc = []
    for k in range(13):
        a = 0.45 + (k / 12) * (math.pi - 0.9)
        arc.append((L + math.cos(a) * (front_r + 0.1), front_r + math.sin(a) * (front_r + 0.1)))
    for k in range(12, -1, -1):
        a = 0.45 + (k / 12) * (math.pi - 0.9)
        arc.append((L + math.cos(a) * (front_r + 0.075), front_r + math.sin(a) * (front_r + 0.075)))
    z0, z1 = sorted((s * (front_z - front_w / 2 - 0.05), s * (front_z + front_w / 2 + 0.05)))
    M.extrude_profile(PAINT, arc, z0, z1)
    M.tube(CH, (L, front_r + 0.08, s * (front_z - 0.3)), (L + 0.02, front_r + 0.72, s * (front_z - 0.1)), 0.018, 8)
M.tube(STEEL, (L - 0.28, 0.46, -0.72), (L - 0.28, 0.46, 0.72), 0.022, 8)  # track rod
# the weight bracket and a stack of suitcase weights
M.box(CH, L + 0.62, L + 0.95, 0.5, 1.02, -0.4, 0.4)
for k in range(7):
    z = -0.51 + k * 0.17
    M.box(BLACK, L + 0.9, L + 1.32, 0.5, 1.0, z - 0.07, z + 0.07)
    M.tube(CH, (L + 1.1, 0.93, z), (L + 1.33, 1.05, z), 0.018, 6)
M.tube(CH, (L + 0.98, 0.72, -0.62), (L + 0.98, 0.72, 0.62), 0.024, 8)

# ---- exhaust and air intake rise beside the cab
M.path(STEEL, [(1.0, 1.9, 0.33), (1.02, 2.2, 0.36), (1.02, 2.72, 0.36), (1.02, 2.96, 0.36), (0.95, 3.08, 0.36)], 0.055, 12, soft=True)
M.tube(STEEL, (1.02, 2.1, 0.36), (1.02, 2.62, 0.36), 0.09, 14)  # muffler
M.tube(BLACK, (1.02, 2.14, 0.36), (1.02, 2.58, 0.36), 0.098, 14, caps=False)  # its heat shield
M.tube(CH, (1.02, 1.92, -0.33), (1.02, 2.3, -0.33), 0.085, 14)
M.tube(BLACK, (1.02, 2.3, -0.33), (1.02, 2.72, -0.33), 0.12, 16)  # pre-cleaner bowl
M.tube(CH, (1.02, 2.72, -0.33), (1.02, 2.76, -0.33), 0.135, 16)

# ---- cab: lower shell, heavy corner posts, curved roof, glass, door furniture
M.loft(PAINT, [superellipse(0, 1.2, 0.72, 0.24, 20, 4, x=-0.82), superellipse(0, 1.2, 0.74, 0.24, 20, 4, x=0.0), superellipse(0, 1.2, 0.68, 0.24, 20, 4, x=0.82)], close_ends=True, soft=False)
M.box(BLACK, -0.8, 0.8, 0.98, 1.0, -0.7, 0.7)
W_LO, W_HI = 0.74, 0.7  # half width at sill and eaves
Y0, Y1 = 1.4, 2.84
FR0, FR1 = 0.84, 0.72  # the front glass leans back
BK0, BK1 = -0.82, -0.72
# glass: the four panes as a closed tapering shell, just inside the frame
M.loft(GLASS, [[(BK0, Y0, -W_LO), (BK0, Y0, W_LO), (FR0, Y0, W_LO), (FR0, Y0, -W_LO)], [(BK1, Y1, -W_HI), (BK1, Y1, W_HI), (FR1, Y1, W_HI), (FR1, Y1, -W_HI)]], close_ends=False, soft=False)
for s in (-1, 1):
    for (x0, x1) in ((FR0 + 0.02, FR1 + 0.02), (BK0 - 0.02, BK1 - 0.02), (0.1, 0.08)):
        M.tube(CH, (x0, Y0 - 0.05, s * (W_LO + 0.01)), (x1, Y1 + 0.04, s * (W_HI + 0.01)), 0.038, 10)
    # door frame around the glass, its handle, the grab rail and steps up to it
    M.tube(CH, (0.08, Y0 - 0.02, s * (W_LO + 0.015)), (FR0 + 0.02, Y0 - 0.02, s * (W_LO + 0.015)), 0.018, 8)
    M.tube(CH, (0.08, Y0 - 0.02, s * (W_LO + 0.015)), (BK0 - 0.02, Y0 - 0.02, s * (W_LO + 0.015)), 0.018, 8)
    M.tube(CH, (0.08, Y1 + 0.02, s * (W_HI + 0.015)), (FR1 + 0.02, Y1 + 0.02, s * (W_HI + 0.015)), 0.018, 8)
    M.tube(CH, (0.08, Y1 + 0.02, s * (W_HI + 0.015)), (BK1 - 0.02, Y1 + 0.02, s * (W_HI + 0.015)), 0.018, 8)
    M.box(CH, 0.2, 0.34, 1.6, 1.635, *sorted((s * (W_LO + 0.0), s * (W_LO + 0.03))))
    M.path(STEEL, [(0.62, 1.15, s * 0.83), (0.66, 1.65, s * 0.82), (0.62, 2.2, s * 0.8)], 0.016, 8)
    # the mirror on its arm
    M.path(CH, [(0.68, 2.72, s * 0.72), (0.72, 2.74, s * 0.95), (0.74, 2.62, s * 1.14)], 0.014, 6)
    M.box(BLACK, 0.71, 0.77, 2.3, 2.62, *sorted((s * 1.06, s * 1.24)))
    # the steps
    for k in range(3):
        y = 0.52 + k * 0.28
        M.box(STEEL, 0.24, 0.64, y, y + 0.03, *sorted((s * 0.66, s * 0.9)))
    M.box(CH, 0.22, 0.25, 0.46, 1.1, *sorted((s * 0.66, s * 0.9)))
    M.box(CH, 0.63, 0.66, 0.46, 1.1, *sorted((s * 0.66, s * 0.9)))
    # wipers
    M.path(BLACK, [(FR0 - 0.01, Y0 + 0.03, s * 0.34), (FR0 - 0.06, Y0 + 0.6, s * 0.2)], 0.008, 5, soft=False) if False else None
# the wiper on the windscreen
M.tube(BLACK, (FR0 + 0.012, Y0 + 0.04, 0.0), (FR0 - 0.05, Y0 + 0.72, -0.26), 0.009, 5)
# the roof: crowned, overhanging, with a sun visor and a slight lip
rr = []
for x, half, y in ((-1.0, 0.72, 2.86), (-0.98, 0.82, 2.91), (-0.6, 0.88, 3.0), (0.0, 0.9, 3.03), (0.6, 0.88, 3.0), (0.98, 0.84, 2.92), (1.02, 0.74, 2.87)):
    rr.append(superellipse(0, y - 0.03, half, 0.045, 20, 3.8, x=x))
M.loft(ROOF, rr, close_ends=True)
# the work lamps along the roof edge, and the beacon's base
for s in (-1, 1):
    M.box(BLACK, 0.99, 1.07, 2.84, 2.94, *sorted((s * 0.3, s * 0.56)))
    M.box(LAMP, 1.07, 1.08, 2.85, 2.93, *sorted((s * 0.32, s * 0.54)))
    M.box(BLACK, -1.05, -0.98, 2.84, 2.93, *sorted((s * 0.34, s * 0.54)))
    M.box(LAMP, -1.06, -1.05, 2.85, 2.92, *sorted((s * 0.36, s * 0.52)))
M.tube(CH, (0.15, 2.99, 0.55), (0.15, 3.07, 0.55), 0.06, 12)

# ---- rear axle trumpets, fuel tanks, fenders
for s in (-1, 1):
    M.tube(CH, (0, rear_r, s * 0.3), (0, rear_r, s * (rear_z - 0.2)), 0.2, 16, r1=0.11)
    M.tube(CH, (0, rear_r, s * (rear_z - 0.24)), (0, rear_r, s * (rear_z - 0.12)), 0.14, 16)
    # fuel tank ahead of the axle, under the steps' side
    M.loft(PAINT, [superellipse(0, 0.86, 0.13, 0.22, 16, 3.5, x=0.72), superellipse(0, 0.86, 0.13, 0.22, 16, 3.5, x=1.2)], soft=False) if False else None
    # the fender: a deep curved shell with a rolled outer lip, and its stay to the cab
    arc_o, arc_i = [], []
    for k in range(25):
        a = 0.2 + (k / 24) * (math.pi - 0.42)
        arc_o.append((math.cos(a) * (rear_r + 0.13), rear_r + math.sin(a) * (rear_r + 0.13)))
        arc_i.append((math.cos(a) * (rear_r + 0.10), rear_r + math.sin(a) * (rear_r + 0.10)))
    z0, z1 = sorted((s * (rear_z - rear_w / 2 - 0.1), s * (rear_z + rear_w / 2 + 0.07)))
    M.extrude_profile(PAINT, arc_o + arc_i[::-1], z0, z1)
    # the flat inner wall from fender down to the axle
    inner = [(math.cos(0.2 + k / 24 * (math.pi - 0.42)) * (rear_r + 0.1), rear_r + math.sin(0.2 + k / 24 * (math.pi - 0.42)) * (rear_r + 0.1)) for k in range(25)]
    zi0, zi1 = sorted((s * (rear_z - rear_w / 2 - 0.12), s * (rear_z - rear_w / 2 - 0.09)))
    M.extrude_profile(BLACK, inner, zi0, zi1)
    # lights on the fender's back
    a = 0.2 + (20 / 24) * (math.pi - 0.42)
    x_t, y_t = math.cos(a) * (rear_r + 0.16), rear_r + math.sin(a) * (rear_r + 0.16)
    zt = s * (rear_z + 0.1)
    M.box(TAIL, x_t - 0.03, x_t + 0.03, y_t - 0.1, y_t + 0.03, zt - 0.08, zt + 0.08)
    M.box(AMBER, x_t - 0.03, x_t + 0.03, y_t + 0.04, y_t + 0.12, zt - 0.08, zt + 0.08)
M.box(PAINT, 0.62, 1.2, 0.68, 1.08, -0.72, -0.42)  # fuel tank, left
M.box(PAINT, 0.62, 1.2, 0.68, 1.08, 0.42, 0.72)    # hydraulic oil tank, right
M.tube(BLACK, (0.92, 1.08, -0.56), (0.92, 1.14, -0.56), 0.06, 12)

# ---- the hitch: drawbar, lift arms, top link, PTO, the hoses
M.box(CH, -1.0, -0.65, 0.6, 1.25, -0.42, 0.42)
M.box(CH, hitch - 0.12, -0.6, 0.48, 0.6, -0.14, 0.14)
M.tube(STEEL, (hitch, 0.4, 0), (hitch, 0.72, 0), 0.035, 10)
for s in (-1, 1):
    M.path(CH, [(-0.78, 0.74, s * 0.4), (-1.15, 0.84, s * 0.4), (-1.5, 0.95, s * 0.38)], 0.042, 8, soft=False)
    M.tube(CH, (-0.72, 1.28, s * 0.3), (-1.08, 0.88, s * 0.39), 0.028, 8)
    M.tube(STEEL, (-0.72, 1.28, s * 0.42), (-0.82, 0.8, s * 0.42), 0.035, 10)
    M.tube(BLACK, (-0.82, 0.8, s * 0.42), (-0.9, 0.5, s * 0.42), 0.022, 8)
    # the coupler hoses, hanging from the remotes
    for dz in (0.0, 0.08):
        M.path(BLACK, [(-0.95, 1.2, s * (0.08 + dz)), (-1.08, 1.02, s * (0.09 + dz)), (-1.2, 0.86, s * (0.13 + dz))], 0.012, 6)
M.tube(STEEL, (-0.72, 1.3, 0), (-1.42, 1.22, 0), 0.042, 10)  # the top link
M.tube(BLACK, (-1.0, 1.26, 0), (-1.25, 1.24, 0), 0.05, 10)
M.tube(STEEL, (-0.7, 0.68, 0), (-0.98, 0.66, 0), 0.04, 10)  # PTO stub

# ---- wheels, in their own frames
lug_tyre(M, "rearWheel.tyre", "rearWheel.rim", rear_r, rear_w, 22, 0.58)
lug_tyre(M, "frontWheel.tyre", "frontWheel.rim", front_r, front_w, 18, 0.58)

obs = M.finish(bevel_width=0.008, bevel_segments=1)
body = [o for o in obs if o.name.startswith("parts__")]
wheels = [o for o in obs if not o.name.startswith("parts__")]
lib.bake_occlusion(body, rays=20, reach=1.2)
for w in wheels:
    lib.bake_occlusion([w], ground=False, rays=12, reach=0.5, extra=[o for o in wheels if o is not w and o.name.split("__")[0] == w.name.split("__")[0]])
lib.export_glb(os.path.join(out, "rowTractor.glb"), obs)
print(f"[tractor] {lib.tris(obs)} tris: " + ", ".join(f"{o.name}={lib.tris([o])}" for o in obs), flush=True)
