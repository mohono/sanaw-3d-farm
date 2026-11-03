"""The grain-cart outfit, modelled in detail to the simulation's dimensions (src/farm/cartModel.ts): an articulated
four-track tractor (front half with engine, cab and front tracks about the joint; rear half with its tracks and
hitch) and the tracked grain cart with its folding corner auger. Every moving piece keeps the frame and the point
it hangs from, so the farm animates them unchanged.

Farm frame: x forward, y up, z across (left is -z).

usage: blender -b -P cart.py -- <out dir>
"""
import math, os, sys

import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import lib
from lib import superellipse
from kit import Combo, xsection, side, plate, zbox, cyl_z, rail, hose, hull_loop, belt, track_wheel, crawler_lug, lamp_box, export

out = lib.argv_after_dashes()[0]
lib.reset()

# ---- the simulation's dimensions (must match src/farm/cartModel.ts) ------------------------------------------
T = 0.07  # belt thickness
TRACK_X, TRACK_Z, TRACK_W, HITCH_X = 1.95, 1.52, 0.76, -4.2
BEACON = (0.7, 3.86, 0.0)
QUAD = [(0.0, 0.98 + T, 0.5), (0.98, 0.36 + T, 0.36), (-0.98, 0.36 + T, 0.36), (0.33, 0.17 + T, 0.17), (-0.33, 0.17 + T, 0.17)]
C_HITCH, C_TRACK_Z, C_TRACK_W = 5.0, 1.55, 0.76
BIN = dict(x0=-3.2, x1=3.0, half=1.9, rim=3.45, floor=1.25, knee=2.35, trough=0.45)
CART_WHEELS = [(1.1, 0.42 + T, 0.42), (-1.1, 0.42 + T, 0.42), (0.37, 0.16 + T, 0.16), (-0.37, 0.16 + T, 0.16)]
AUG = dict(x=2.72, z=-1.45, pivot=3.98, len=4.4, r=0.25)


def leaves(prefix):
    return tuple(prefix + k for k in ("paint", "accent", "chassis", "steel", "rubber", "glass", "roof", "rim", "lamp", "tail", "amber", "orange", "black", "decal", "window"))


def track_unit(M, pre, cx, z, w, wheels, frame=True):
    """A crawler unit: the belt round its wheels, the wheels themselves (twinned), a bogie frame between them."""
    PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = leaves(pre)
    belt(M, RUBBER, hull_loop([(x, y, r) for x, y, r in wheels], 140), cx, z, w, T)
    for x, y, r in wheels:
        big = r > 0.3
        track_wheel(M, RUBBER if r < 0.45 else RIM, RIM, STEEL, BLACK, cx + x, y, z, r, w * (0.34 if big else 0.26), twin=w * 0.26)
        if r >= 0.45:
            # the drive wheel: a steel drum with drive bars across its face that the belt's horns run on
            for k in range(16):
                a = 2 * math.pi * k / 16
                M.box(CH, cx + x + math.cos(a) * (r - 0.03) - 0.03, cx + x + math.cos(a) * (r - 0.03) + 0.03, y + math.sin(a) * (r - 0.03) - 0.03, y + math.sin(a) * (r - 0.03) + 0.03, z - 0.08, z + 0.08)
    # horns down the middle of the belt's inner face
    xs = [x for x, _, _ in wheels]
    for xh in [min(xs) + 0.08 + k * 0.2 for k in range(int((max(xs) - min(xs) - 0.16) / 0.2) + 1)]:
        M.box(RUBBER, cx + xh - 0.035, cx + xh + 0.035, 0.0, 0.08, z - 0.035, z + 0.035)
    if frame:
        lo = [w_ for w_ in wheels if w_[2] < 0.45]
        x0, x1 = min(x for x, _, _ in lo), max(x for x, _, _ in lo)
        M.box(CH, cx + x0 + 0.1, cx + x1 - 0.1, 0.3, 0.55, z - 0.07, z + 0.07)
        for x, y, r in lo:
            if r < 0.3:
                M.box(CH, cx + x - 0.12, cx + x + 0.12, y - 0.05, 0.4, z - 0.06, z + 0.06)


def cab(M, pre, x0, x1, y0, glass_top, half, front_lean, roof_over=0.1, door_side=-1, lamps=(), beacon=None):
    """A tractor cab: a base, see-through glass between slim black pillars, an interior, a rounded roof with lamps."""
    PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = leaves(pre)
    fx0, fx1 = x1 - 0.05, x1 - 0.05 - front_lean
    plate(M, WINDOW, [(fx0, y0 + 0.03, -half + 0.05), (fx0, y0 + 0.03, half - 0.05), (fx1, glass_top - 0.02, half - 0.05), (fx1, glass_top - 0.02, -half + 0.05)], 0.016)
    for s in (-1, 1):
        plate(M, WINDOW, [(x0 + 0.06, y0 + 0.03, s * (half - 0.01)), (fx0 - 0.03, y0 + 0.03, s * (half - 0.01)), (fx1 - 0.03, glass_top - 0.02, s * (half - 0.01)), (x0 + 0.08, glass_top - 0.02, s * (half - 0.01))], 0.016)
        M.tube(BLACK, (fx0, y0, s * half), (fx1, glass_top, s * half), 0.04, 10)
        M.tube(BLACK, (x0 + 0.04, y0, s * half), (x0 + 0.06, glass_top, s * half), 0.045, 10)
        M.box(BLACK, x0, fx0, y0 - 0.02, y0 + 0.04, s * half - 0.03, s * half + 0.03)
        # mirrors on arms off the front pillars
        M.path(BLACK, [(fx1 + 0.02, glass_top - 0.3, s * half), (fx1 + 0.06, glass_top - 0.28, s * (half + 0.3)), (fx1 + 0.08, glass_top - 0.33, s * (half + 0.48))], 0.02, 8, soft=False)
        zbox(M, BLACK, fx1, fx1 + 0.12, glass_top - 0.78, glass_top - 0.3, s * (half + 0.33), s * (half + 0.6))
        zbox(M, GLASS, fx1 - 0.014, fx1, glass_top - 0.75, glass_top - 0.33, s * (half + 0.35), s * (half + 0.58))
    plate(M, WINDOW, [(x0 + 0.02, y0 + 0.3, -half + 0.06), (x0 + 0.02, y0 + 0.3, half - 0.06), (x0 + 0.04, glass_top - 0.02, half - 0.06), (x0 + 0.04, glass_top - 0.02, -half + 0.06)], 0.016)
    M.box(PAINT, x0 - 0.01, x0 + 0.04, y0, y0 + 0.3, -half, half)
    # the door, its seal and handle (on the side the steps are)
    xd = (x0 + fx0) / 2 + 0.1
    M.box(BLACK, xd - 0.01, xd + 0.01, y0, glass_top, door_side * half - 0.02, door_side * half + 0.02)
    zbox(M, STEEL, x0 + 0.2, x0 + 0.27, y0 + 0.75, y0 + 0.95, door_side * (half + 0.015), door_side * (half + 0.035))
    # inside: floor, seat, wheel, console with its terminal, dash
    M.box(BLACK, x0 + 0.05, fx0 - 0.02, y0, y0 + 0.02, -half + 0.05, half - 0.05)
    sx = x0 + (fx0 - x0) * 0.42
    M.box(CH, sx - 0.2, sx + 0.2, y0, y0 + 0.3, -0.2, 0.2)
    M.box(BLACK, sx - 0.26, sx + 0.3, y0 + 0.3, y0 + 0.42, -0.27, 0.27)
    plate(M, BLACK, [(sx - 0.3, y0 + 0.42, -0.26), (sx - 0.3, y0 + 0.42, 0.26), (sx - 0.4, y0 + 1.02, 0.24), (sx - 0.4, y0 + 1.02, -0.24)], 0.11)
    M.tube(BLACK, (fx0 - 0.25, y0, 0.0), (fx0 - 0.45, y0 + 0.62, 0.0), 0.045, 10)
    M.tube(BLACK, (fx0 - 0.47, y0 + 0.64, 0.0), (fx0 - 0.5, y0 + 0.68, 0.0), 0.19, 20)
    M.box(CH, sx - 0.1, sx + 0.55, y0 + 0.3, y0 + 0.48, 0.3, 0.52)
    plate(M, BLACK, [(sx + 0.62, y0 + 0.72, 0.42), (sx + 0.62, y0 + 0.72, 0.64), (sx + 0.56, y0 + 0.94, 0.64), (sx + 0.56, y0 + 0.94, 0.42)], 0.035)
    M.tube(CH, (sx + 0.5, y0 + 0.48, 0.5), (sx + 0.6, y0 + 0.74, 0.53), 0.022, 6)
    M.box(CH, fx0 - 0.22, fx0 - 0.04, y0, y0 + 0.2, -half + 0.08, half - 0.08)
    # roof: a rounded shell overhanging the glass, lamps in its front edge, the beacon's base
    side(M, ROOF, [(x0 - roof_over, glass_top), (x1 - 0.05 - front_lean + roof_over + 0.05, glass_top), (x1 + roof_over * 0.5, glass_top + 0.08), (x1 + roof_over * 0.5, glass_top + 0.16),
                   (x1 - 0.1, glass_top + 0.21), (x0 - roof_over + 0.05, glass_top + 0.21), (x0 - roof_over - 0.02, glass_top + 0.14)], -half - roof_over, half + roof_over, model=M.round)
    for z in lamps:
        lamp_box(M, BLACK, LAMP, x1 + roof_over * 0.5, glass_top + 0.04, glass_top + 0.15, z - 0.11, z + 0.11)
    if beacon:
        M.tube(CH, (beacon[0], glass_top + 0.2, beacon[2]), (beacon[0], beacon[1] - 0.09, beacon[2]), 0.07, 14)
    M.tube(BLACK, (x0 + 0.2, glass_top + 0.21, half - 0.2), (x0 + 0.2, glass_top + 0.6, half - 0.2), 0.008, 5)


def arch_fender(M, leaf, cx, z, w, wheels, gap=0.1, t=0.06):
    """A fender arching over a track unit: it follows the belt's upper run (drive wheel and all) at a clearance that
    leaves room for the lugs, so the moving lugs never show through it."""
    loop = hull_loop(wheels, 140)
    top = [(p, n) for p, n in loop if n[1] > 0.2]
    # the loop runs forward along the bottom, up the front, back over the top: the upper run is one stretch of it
    i0 = max(range(len(loop)), key=lambda i: (loop[i][1][1] > 0.2) and not (loop[i - 1][1][1] > 0.2))
    run = []
    i = i0
    while loop[i % len(loop)][1][1] > 0.2:
        run.append(loop[i % len(loop)])
        i += 1
    off = T + 0.05 + gap
    inner = [(cx + px + nx * off, py + ny * off) for (px, py), (nx, ny) in run]
    outer = [(cx + px + nx * (off + t), py + ny * (off + t)) for (px, py), (nx, ny) in run]
    side(M, leaf, inner + outer[::-1], z - w / 2 - 0.06, z + w / 2 + 0.06)


# ================================================================================================================
# the tractor
# ================================================================================================================
TR = Combo("cartTractor")
PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = leaves("front.")
for s in (-1, 1):
    track_unit(TR, "front.", TRACK_X, s * TRACK_Z, TRACK_W, QUAD)
    track_unit(TR, "rear.", -TRACK_X, s * TRACK_Z, TRACK_W, QUAD)

# frame: side rails, cross members, the engine's sump between them, the front axle
for s in (-1, 1):
    TR.box(CH, 0.15, 4.35, 0.62, 1.3, s * 0.4, s * 0.55) if s > 0 else TR.box(CH, 0.15, 4.35, 0.62, 1.3, -0.55, -0.4)
for x in (0.6, 1.4, 2.9, 3.9):
    TR.box(CH, x - 0.06, x + 0.06, 0.8, 1.2, -0.45, 0.45)
TR.box(BLACK, 2.0, 3.8, 0.7, 1.3, -0.38, 0.38)
TR.box(CH, TRACK_X - 0.3, TRACK_X + 0.3, 0.75, 1.12, -TRACK_Z + 0.2, TRACK_Z - 0.2)
for s in (-1, 1):  # final drives into the drive wheels
    TR.tube(CH, (TRACK_X, 1.05, s * (TRACK_Z - 0.48)), (TRACK_X, 1.05, s * (TRACK_Z - 0.3)), 0.28, 24)
# the hood: one flowing skin from the cab to the nose, sloping and narrowing to the front
rings = []
for x, top, half in ((1.62, 2.5, 0.64), (2.2, 2.5, 0.64), (2.9, 2.48, 0.635), (3.6, 2.44, 0.625), (4.05, 2.39, 0.61), (4.25, 2.33, 0.585), (4.33, 2.26, 0.55)):
    rings.append(superellipse(0, (top + 1.28) / 2, half, (top - 1.28) / 2, 28, 3.6, x=x))
TR.loft(PAINT, rings, close_ends=True)
for s in (-1, 1):
    # the teal line along the hood's shoulder, the louvred side panels, the service catch
    for (xa, ya, ha), (xb, yb, hb) in zip(((1.7, 2.09, 0.641), (2.9, 2.09, 0.636), (3.6, 2.08, 0.626)), ((2.9, 2.09, 0.636), (3.6, 2.08, 0.626), (4.2, 2.06, 0.6))):
        plate(TR, ACCENT, [(xa, ya + 0.04, s * ha), (xb, yb + 0.04, s * hb), (xb, yb - 0.04, s * hb), (xa, ya - 0.04, s * ha)], 0.006)
    zbox(TR, BLACK, 2.35, 3.95, 1.42, 1.92, s * 0.62, s * 0.63)
    for k in range(9):
        x = 2.4 + k * 0.17
        zbox(TR, CH, x, x + 0.09, 1.45, 1.89, s * 0.625, s * 0.645)
    zbox(TR, STEEL, 2.0, 2.08, 1.62, 1.7, s * 0.64, s * 0.655)
    # headlights high on the nose, in dark housings
    zbox(TR, BLACK, 4.18, 4.3, 2.06, 2.28, s * 0.28, s * 0.56)
    zbox(TR, LAMP, 4.29, 4.31, 2.09, 2.25, s * 0.31, s * 0.53)
# the grille set in the nose: a dark recess and its bars, the pressed surround
TR.loft(BLACK, [superellipse(0, 1.75, 0.5, 0.42, 20, 3.0, x=4.3), superellipse(0, 1.75, 0.5, 0.42, 20, 3.0, x=4.345)], soft=False)
for k in range(10):
    y = 1.38 + k * 0.078
    TR.box(CH, 4.33, 4.355, y, y + 0.03, -0.47, 0.47)
TR.box(CH, 4.335, 4.36, 1.34, 2.16, -0.015, 0.015)
# front ballast: the bracket and a stack of suitcase weights with their hand grips
TR.box(CH, 4.3, 4.6, 0.7, 1.32, -0.45, 0.45)
for k in range(7):
    y = 0.72 + k * 0.09
    TR.box(CH, 4.6, 4.88, y, y + 0.08, -0.56, 0.56)
    TR.path(STEEL, [(4.88, y + 0.02, -0.12), (4.95, y + 0.04, -0.08), (4.95, y + 0.04, 0.08), (4.88, y + 0.02, 0.12)], 0.012, 6, soft=False)
# exhaust stack and air pre-cleaner just ahead of the cab
TR.tube(STEEL, (1.95, 2.45, 0.38), (1.95, 3.65, 0.38), 0.075, 14)
TR.tube(CH, (1.95, 2.48, 0.38), (1.95, 2.95, 0.38), 0.1, 14)
TR.tube(BLACK, (1.95, 3.65, 0.38), (1.99, 3.72, 0.38), 0.085, 14)
TR.tube(CH, (1.95, 2.45, -0.38), (1.95, 2.92, -0.38), 0.08, 12)
TR.tube(CH, (1.95, 2.92, -0.38), (1.95, 3.18, -0.38), 0.16, 20)
TR.tube(BLACK, (1.95, 3.18, -0.38), (1.95, 3.23, -0.38), 0.18, 20)
TR.tube(BLACK, (1.95, 3.0, -0.38), (1.95, 3.08, -0.38), 0.165, 20)
# fenders over the front tracks: a pressed shell with a rolled edge, and a mud flap behind
for s in (-1, 1):
    arch_fender(TR, PAINT, TRACK_X, s * TRACK_Z, TRACK_W, QUAD)
    zbox(TR, AMBER, TRACK_X + 1.05, TRACK_X + 1.15, 1.2, 1.28, s * (TRACK_Z + TRACK_W / 2 + 0.06), s * (TRACK_Z + TRACK_W / 2 + 0.1))
# the cab
TR.box(PAINT, -0.4, 1.65, 1.3, 1.95, -0.875, 0.875)
TR.box(CH, -0.4, 1.65, 1.3, 1.36, -1.0, 1.0)
cab(TR, "front.", -0.4, 1.65, 1.95, 3.55, 0.98, 0.12, roof_over=0.1, door_side=-1, lamps=(-0.6, -0.2, 0.2, 0.6), beacon=BEACON)
# fuel tanks along both sides under the cab, the steps up to the door on the left, the hinge
for s in (-1, 1):
    zbox(TR.round, PAINT, -0.35, 1.25, 0.72, 1.28, s * 0.61, s * 1.03)
    TR.tube(BLACK, (0.9, 1.28, s * 0.85), (0.9, 1.33, s * 0.85), 0.06, 14)
    zbox(TR, ACCENT, -0.35, 1.25, 1.1, 1.14, s * 1.03, s * 1.035)
for k in range(4):
    TR.box(STEEL, 0.15, 0.6, 0.45 + k * 0.36, 0.48 + k * 0.36, -1.21, -0.91)
for x in (0.12, 0.63):
    TR.tube(STEEL, (x, 0.42, -1.2), (x, 1.62, -1.2), 0.02, 8)
TR.path(STEEL, [(0.1, 1.95, -1.02), (0.1, 1.2, -1.18), (0.1, 0.55, -1.2)], 0.02, 8, soft=True)
TR.box(CH, -0.25, 0.25, 0.6, 1.3, -0.25, 0.25)
TR.tube(STEEL, (0.0, 0.5, 0.0), (0.0, 1.4, 0.0), 0.06, 14)  # the articulation pin
for s in (-1, 1):  # steering rams across the joint
    TR.tube(CH, (0.65, 0.95, s * 0.42), (0.1, 0.95, s * 0.3), 0.06, 12)
    TR.tube(STEEL, (0.1, 0.95, s * 0.3), (-0.45, 0.95, s * 0.3), 0.035, 10)
    hose(TR, [(0.6, 1.02, s * 0.5), (0.2, 1.15, s * 0.55), (-0.3, 1.05, s * 0.45)], 0.014, leaf=BLACK)

# --- rear half ---
PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = leaves("rear.")
for s in (-1, 1):
    TR.box(CH, -4.05, -0.15, 0.62, 1.3, s * 0.4, s * 0.55) if s > 0 else TR.box(CH, -4.05, -0.15, 0.62, 1.3, -0.55, -0.4)
    TR.tube(CH, (-TRACK_X, 1.05, s * (TRACK_Z - 0.48)), (-TRACK_X, 1.05, s * (TRACK_Z - 0.3)), 0.28, 24)
for x in (-0.6, -3.0, -3.9):
    TR.box(CH, x - 0.06, x + 0.06, 0.8, 1.2, -0.45, 0.45)
TR.box(CH, -TRACK_X - 0.3, -TRACK_X + 0.3, 0.75, 1.12, -TRACK_Z + 0.2, TRACK_Z - 0.2)
TR.box(CH, -0.45, -0.15, 0.6, 1.3, -0.3, 0.3)
# the rear deck over the transmission, rounded, with its grab rail and the hydraulic tank
xsection(TR, PAINT, [(-0.65, 1.3), (0.65, 1.3), (0.65, 1.62), (0.52, 1.74), (-0.52, 1.74), (-0.65, 1.62)], -3.35, -0.35, model=TR.round)
zbox(TR, ACCENT, -3.3, -0.4, 1.5, 1.54, -0.655, -0.66)
zbox(TR, ACCENT, -3.3, -0.4, 1.5, 1.54, 0.655, 0.66)
TR.tube(BLACK, (-1.2, 1.74, 0.3), (-1.2, 1.8, 0.3), 0.07, 14)
rail(TR, STEEL, [(-3.3, 1.74, -0.5), (-3.3, 1.74, 0.5)], 0.35, post=0.5, r=0.018)
for s in (-1, 1):
    arch_fender(TR, PAINT, -TRACK_X, s * TRACK_Z, TRACK_W, QUAD)
    # tail lamp and indicator on each fender's back, in a housing
    zbox(TR, BLACK, -TRACK_X - 1.3, -TRACK_X - 1.24, 1.16, 1.48, s * (TRACK_Z + 0.08), s * (TRACK_Z + 0.32))
    zbox(TR, TAIL, -TRACK_X - 1.32, -TRACK_X - 1.29, 1.19, 1.32, s * (TRACK_Z + 0.1), s * (TRACK_Z + 0.3))
    zbox(TR, AMBER, -TRACK_X - 1.32, -TRACK_X - 1.29, 1.35, 1.45, s * (TRACK_Z + 0.1), s * (TRACK_Z + 0.3))
    # the three-point hitch, raised: lower arms, lift rods, the lift rams
    TR.tube(CH, (-3.6, 0.85, s * 0.45), (-4.4, 0.6, s * 0.36), 0.05, 10)
    TR.tube(STEEL, (-3.7, 1.35, s * 0.42), (-4.1, 0.75, s * 0.4), 0.03, 8)
    TR.tube(CH, (-3.3, 0.95, s * 0.5), (-3.65, 1.4, s * 0.47), 0.05, 10)
    lamp_box(TR, BLACK, LAMP, -3.38, 1.62, 1.72, s * 0.3, s * 0.55, face=-1)
TR.tube(STEEL, (-3.8, 1.45, 0), (-4.4, 1.3, 0), 0.04, 10)  # top link
TR.box(CH, -4.05, -3.55, 0.45, 0.68, -0.25, 0.25)  # drawbar
TR.box(CH, -4.32, -4.05, 0.5, 0.63, -0.18, 0.18)
TR.tube(STEEL, (HITCH_X, 0.4, 0), (HITCH_X, 0.8, 0), 0.04, 10)  # its pin
TR.tube(STEEL, (HITCH_X, 0.8, 0), (HITCH_X + 0.08, 0.86, 0.0), 0.015, 6)
TR.box(BLACK, -3.62, -3.4, 1.02, 1.26, -0.45, 0.45)  # hydraulic couplers
for k in range(6):
    TR.tube(ORANGE if k % 2 else TAIL, (-3.62, 1.08 + (k // 3) * 0.1, -0.3 + (k % 3) * 0.3), (-3.68, 1.08 + (k // 3) * 0.1, -0.3 + (k % 3) * 0.3), 0.025, 8)
TR.tube(STEEL, (-3.5, 0.82, 0), (-3.75, 0.82, 0), 0.04, 12)  # PTO stub
crawler_lug(TR, "lug", TRACK_W)

tr = TR.finish()
lib.bake_occlusion([o for o in tr if o.name.startswith("front__")], rays=18, reach=1.2)
lib.bake_occlusion([o for o in tr if o.name.startswith("rear__")], rays=18, reach=1.2)
export(out, "cartTractor", tr, "cart")

# ================================================================================================================
# the grain cart
# ================================================================================================================
CA = Combo("cart")
PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = leaves("parts.")
b = BIN
for s in (-1, 1):
    track_unit(CA, "parts.", 0.0, s * C_TRACK_Z, C_TRACK_W, CART_WHEELS)
    # a mudguard over each track, curving down at both ends
    side(CA, PAINT, [(-1.6, 1.08), (-1.3, 1.08), (-1.15, 1.2), (1.15, 1.2), (1.3, 1.08), (1.6, 1.08), (1.4, 1.3), (-1.4, 1.3)],
         s * (C_TRACK_Z - C_TRACK_W / 2 - 0.05), s * (C_TRACK_Z + C_TRACK_W / 2 + 0.05), model=CA.round)
    CA.tube(CH, (0.0, 0.68, s * (C_TRACK_Z - 0.48)), (0.0, 0.68, s * (C_TRACK_Z - 0.3)), 0.2, 20)
CA.box(CH, -1.5, 1.5, 0.72, 1.2, -C_TRACK_Z + 0.15, C_TRACK_Z - 0.15)  # axle frame
for s in (-1, 1):
    CA.box(CH, -2.8, 2.8, 0.95, 1.3, s * 0.42, s * 0.6) if s > 0 else CA.box(CH, -2.8, 2.8, 0.95, 1.3, -0.6, -0.42)
for x in (-2.4, -1.2, 1.2, 2.4):
    CA.box(CH, x - 0.05, x + 0.05, 1.0, 1.28, -0.6, 0.6)
# the bin: a U-section shell (outer and inner faces), its end walls, rim channels, the teal band, stiffeners
outer = [(-b["half"], b["rim"]), (-b["half"], b["knee"]), (-b["trough"], b["floor"]), (b["trough"], b["floor"]), (b["half"], b["knee"]), (b["half"], b["rim"])]
th = 0.06
inner = [(z * ((b["half"] - th) / b["half"]), y + (th if y < b["rim"] else 0)) for z, y in outer][::-1]
xsection(CA, PAINT, outer + inner, b["x0"], b["x1"], model=CA.round)
for x in (b["x0"], b["x1"]):
    xsection(CA, PAINT, outer, x - th / 2, x + th / 2)
for s in (-1, 1):
    CA.box(CH, b["x0"] - 0.05, b["x1"] + 0.05, b["rim"] - 0.03, b["rim"] + 0.08, s * b["half"] - 0.07, s * b["half"] + 0.07)
    zbox(CA, ACCENT, b["x0"] + 0.1, b["x1"] - 0.1, b["rim"] - 0.44, b["rim"] - 0.3, s * (b["half"] + 0.005), s * (b["half"] + 0.014))
    zbox(CA, ACCENT, b["x0"] + 0.1, b["x1"] - 0.1, b["rim"] - 0.25, b["rim"] - 0.225, s * (b["half"] + 0.005), s * (b["half"] + 0.014))
    x = b["x0"] + 0.6
    while x < b["x1"] - 0.3:
        # a stiffener down the flat side and on along the sloping lower side
        zbox(CA, PAINT, x, x + 0.08, b["knee"], b["rim"] - 0.03, s * (b["half"] - 0.01), s * (b["half"] + 0.03))
        plate(CA, PAINT, [(x, b["knee"], s * (b["half"] + 0.02)), (x + 0.08, b["knee"], s * (b["half"] + 0.02)), (x + 0.08, b["floor"] + 0.1, s * (b["trough"] + 0.06)), (x, b["floor"] + 0.1, s * (b["trough"] + 0.06))], 0.04)
        x += 1.2
    # warning labels and reflectors on the sides
    zbox(CA, DECAL, b["x1"] - 0.6, b["x1"] - 0.3, 2.7, 2.86, s * (b["half"] + 0.005), s * (b["half"] + 0.012))
    zbox(CA, ORANGE, b["x0"] + 0.15, b["x0"] + 0.27, 2.55, 2.67, s * (b["half"] + 0.005), s * (b["half"] + 0.014))
    zbox(CA, TAIL, b["x0"] + 0.15, b["x0"] + 0.27, 2.4, 2.52, s * (b["half"] + 0.005), s * (b["half"] + 0.014))
for x in (b["x0"], b["x1"]):
    CA.box(CH, x - 0.05, x + 0.05, b["rim"] - 0.03, b["rim"] + 0.08, -b["half"] - 0.06, b["half"] + 0.06)
# the roll tarp, rolled up along the right rim (open), its bows and the crank down the rear corner
CA.tube(BLACK, (b["x0"], b["rim"] + 0.17, b["half"] - 0.06), (b["x1"], b["rim"] + 0.17, b["half"] - 0.06), 0.11, 16)
for x in (b["x0"] + 1.0, (b["x0"] + b["x1"]) / 2, b["x1"] - 1.0):
    CA.path(STEEL, [(x, b["rim"] + 0.06, -b["half"]), (x, b["rim"] + 0.34, -0.6), (x, b["rim"] + 0.38, 0.0), (x, b["rim"] + 0.34, 0.6), (x, b["rim"] + 0.06, b["half"])], 0.018, 6)
CA.tube(STEEL, (b["x0"] - 0.05, b["rim"] + 0.17, b["half"] - 0.06), (b["x0"] - 0.3, 1.6, b["half"] + 0.1), 0.02, 6)
CA.tube(BLACK, (b["x0"] - 0.3, 1.6, b["half"] + 0.1), (b["x0"] - 0.3, 1.5, b["half"] + 0.18), 0.03, 6)
# a sight window and a ladder with its rails on the front wall
zbox(CA, GLASS, b["x1"] + 0.03, b["x1"] + 0.05, 2.6, 3.1, 0.25, 0.75)
zbox(CA, CH, b["x1"] + 0.025, b["x1"] + 0.055, 2.56, 3.14, 0.21, 0.79)
for k in range(6):
    CA.box(STEEL, b["x1"] + 0.05, b["x1"] + 0.14, 1.4 + k * 0.36, 1.43 + k * 0.36, 1.04, 1.46)
for z in (1.04, 1.46):
    CA.tube(STEEL, (b["x1"] + 0.12, 1.3, z), (b["x1"] + 0.12, b["rim"] + 0.4, z), 0.02, 8)
    CA.path(STEEL, [(b["x1"] + 0.12, b["rim"] + 0.4, z), (b["x1"] + 0.06, b["rim"] + 0.55, z), (b["x1"] - 0.2, b["rim"] + 0.5, z)], 0.02, 8)
# the tongue: an A-frame to the hitch, its jack folded, the hoses, the guarded PTO shaft beside it
for s in (-1, 1):
    a_, b_ = Vector((b["x1"] - 0.2, 1.15, s * 0.6)), Vector((C_HITCH - 0.25, 0.66, s * 0.08))
    d = (b_ - a_).normalized()
    CA.tube(CH, a_, b_, 0.085, 10)
CA.box(CH, C_HITCH - 0.45, C_HITCH + 0.05, 0.56, 0.72, -0.15, 0.15)
CA.tube(STEEL, (C_HITCH - 0.02, 0.5, 0), (C_HITCH - 0.02, 0.78, 0), 0.05, 12)
CA.tube(CH, (C_HITCH - 1.1, 0.75, 0.32), (C_HITCH - 1.1, 1.3, 0.32), 0.05, 10)
CA.tube(STEEL, (C_HITCH - 1.1, 1.3, 0.32), (C_HITCH - 1.1, 1.38, 0.32), 0.03, 8)
CA.box(CH, C_HITCH - 1.2, C_HITCH - 1.0, 1.35, 1.4, 0.24, 0.44)
CA.tube(BLACK, (b["x1"], 1.0, -0.4), (C_HITCH - 0.1, 0.72, -0.15), 0.035, 10)
CA.tube(ORANGE, (b["x1"] + 0.3, 0.98, -0.38), (C_HITCH - 0.5, 0.78, -0.18), 0.045, 10)
for k in range(3):
    hose(CA, [(b["x1"] + 0.1, 1.2 + k * 0.04, 0.2 + k * 0.05), (b["x1"] + 1.0, 1.05, 0.18 + k * 0.05), (C_HITCH - 0.7, 0.85, 0.12 + k * 0.05), (C_HITCH - 0.3, 0.9, 0.1 + k * 0.05)], 0.012, leaf=BLACK)
# the corner auger's lower tube up the front-left corner, its gearbox, the fold ram
a = AUG
CA.tube(PAINT, (a["x"], b["floor"], a["z"]), (a["x"], a["pivot"] - 0.1, a["z"]), a["r"] + 0.03, 20)
for y in (1.8, 2.6, 3.3):
    CA.tube(CH, (a["x"], y, a["z"]), (a["x"], y + 0.06, a["z"]), a["r"] + 0.055, 20)
CA.box(CH, a["x"] - 0.3, a["x"] + 0.3, a["pivot"] - 0.32, a["pivot"] + 0.05, a["z"] - 0.28, a["z"] + 0.28)
CA.tube(CH, (a["x"] - 0.15, 2.8, a["z"] + 0.35), (a["x"] - 0.1, a["pivot"] - 0.2, a["z"] + 0.15), 0.05, 10)
CA.tube(STEEL, (a["x"] - 0.1, a["pivot"] - 0.2, a["z"] + 0.15), (a["x"] - 0.05, a["pivot"] + 0.05, a["z"] + 0.05), 0.03, 8)
# lights: tail lamps in housings at the rear, amber corner markers, the slow-vehicle triangle, number plate
for s in (-1, 1):
    zbox(CA, BLACK, b["x0"] - 0.09, b["x0"] - 0.03, 1.5, 1.76, s * 1.22, s * 1.58)
    zbox(CA, TAIL, b["x0"] - 0.1, b["x0"] - 0.085, 1.53, 1.66, s * 1.25, s * 1.55)
    zbox(CA, AMBER, b["x0"] - 0.1, b["x0"] - 0.085, 1.67, 1.73, s * 1.25, s * 1.55)
    zbox(CA, AMBER, b["x1"] - 0.1, b["x1"] + 0.02, 3.2, 3.3, s * (b["half"] + 0.03), s * (b["half"] + 0.08))
smv = CA.bm(ORANGE)
tri = [smv.verts.new((b["x0"] - 0.035, 2.0 + y, z)) for z, y in ((-0.18, 0.0), (0.18, 0.0), (0.0, 0.31))]
tri2 = [smv.verts.new((b["x0"] - 0.05, 2.0 + y, z)) for z, y in ((-0.18, 0.0), (0.18, 0.0), (0.0, 0.31))]
smv.faces.new(tri)
smv.faces.new(tri2[::-1])
for i in range(3):
    smv.faces.new((tri[i], tri2[i], tri2[(i + 1) % 3], tri[(i + 1) % 3]))
CA.box(DECAL, b["x0"] - 0.045, b["x0"] - 0.03, 1.5, 1.64, -0.26, 0.26)
crawler_lug(CA, "lug", C_TRACK_W)
ca = CA.finish()
lib.bake_occlusion([o for o in ca if o.name.startswith("parts__")], rays=18, reach=1.3)
export(out, "cart", ca, "cart")

# the folding upper auger tube, about its pivot, along +z; and the spout hanging from its end
AU = Combo("cartAuger")
AU.tube("paint", (0, 0, 0.1), (0, 0, AUG["len"]), AUG["r"], 24)
z = 0.8
while z < AUG["len"] - 0.2:
    AU.tube("chassis", (0, 0, z), (0, 0, z + 0.07), AUG["r"] + 0.028, 24)
    z += 1.2
el = AU.bm("chassis", soft=True)
bmesh.ops.create_uvsphere(el, u_segments=20, v_segments=12, radius=AUG["r"] + 0.05)
AU.tube("chassis", (0, 0.27, 0.6), (0, 0.27, AUG["len"] - 0.4), 0.03, 8)  # the drive shaft guard along the top
AU.box("black", -0.08, 0.08, AUG["r"] - 0.02, AUG["r"] + 0.1, AUG["len"] - 0.6, AUG["len"] - 0.4)  # spout camera
AU.box("lamp", -0.06, 0.06, AUG["r"] + 0.02, AUG["r"] + 0.08, AUG["len"] - 0.39, AUG["len"] - 0.38)
au = AU.finish()
lib.bake_occlusion(au, ground=False, rays=12, reach=0.5)
export(out, "cartAuger", au, "cart")
SP = Combo("cartSpout")
SP.tube("chassis", (0, 0.05, 0), (0, -0.25, 0), AUG["r"] * 0.95, 18)
SP.tube("chassis", (0, -0.12, 0), (0, -0.08, 0), AUG["r"] * 1.05, 18)
SP.tube("rubber", (0, -0.25, 0), (0, -0.45, 0), AUG["r"] * 0.9, 16, r1=AUG["r"])
sp = SP.finish()
lib.bake_occlusion(sp, ground=False, rays=8, reach=0.3)
export(out, "cartSpout", sp, "cart")
