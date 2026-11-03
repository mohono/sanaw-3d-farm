"""The combine, modelled in detail to the simulation's own dimensions (src/farm/combineModel.ts), so every moving
piece the farm animates still hangs where it did: crawler tracks, steering rear wheels, the reel, the unload auger,
the spreader discs, the rotary screen. Body panels are separate pressed doors with real gaps, the hard edges are
rounded, and the running gear, header and cab carry the small parts a close camera looks for.

Farm frame: x forward, y up, z across (left is -z), origin on the ground under the front axle.

usage: blender -b -P combine.py -- <out dir>
"""
import math, os, sys

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import lib
from lib import Model, lug_tyre

out = lib.argv_after_dashes()[0]
lib.reset()

# ---- the simulation's dimensions (must match src/farm/combineModel.ts) --------------------------------------
WHEELBASE = 3.55
TR_LEN, TR_R, TR_W, TR_Z = 2.1, 0.5, 0.76, 1.47
RW_R, RW_W, RW_Z = 0.82, 0.68, 1.36
HEAD_W, CUT_X = 12.2, 4.95
REEL_X, REEL_Y, REEL_R = 4.4, 1.28, 0.55
AUG_X, AUG_Y, AUG_Z, AUG_LEN, AUG_R = -3.0, 3.62, -1.32, 7.9, 0.21
DISC_R = 0.42
SCREEN_X, SCREEN_Y, SCREEN_R = -4.05, 3.86, 0.72
TK_X0, TK_X1, TK_Z, TK_FLOOR, TK_TOP = -2.75, -0.15, 1.42, 3.05, 3.78
BEACONS = [(0.2, 4.02, -0.95), (0.2, 4.02, 0.95)]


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


def hose(m, pts, r=0.016):
    m.path(P + "black", pts, r, 6, soft=True)


C = Combo("combine")
P = "parts."
PAINT, ACCENT, CH, STEEL, RUBBER, GLASS, ROOF, RIM, LAMP, TAIL, AMBER, ORANGE, BLACK, DECAL, WINDOW = (P + k for k in (
    "paint", "accent", "chassis", "steel", "rubber", "glass", "roof", "rim", "lamp", "tail", "amber", "orange", "black", "decal", "window"))
R = C.round  # big-radius pressed panels


# ================================================================================================================
# body: frame, separator housing, doors, stripe
# ================================================================================================================
C.box(CH, -4.7, 1.15, 0.55, 0.98, -1.0, 1.0)  # main frame
C.box(CH, -4.6, 0.9, 0.98, 1.3, -1.02, 1.02)  # lower body, narrower than the panels above it
# separator housing core, its top chamfered (it reads from above, so the chamfer is a big radius); under the cab
# it stops at the cab floor, so the cab is empty inside behind its glass
xsection(C, PAINT, [(-1.1, 1.28), (1.1, 1.28), (1.1, 2.9), (0.94, 3.06), (-0.94, 3.06), (-1.1, 2.9)], -5.15, -0.05, model=R)
xsection(C, PAINT, [(-1.1, 1.28), (1.1, 1.28), (1.1, 2.05), (-1.1, 2.05)], -0.07, 1.0, model=R)
# graphite skirt along its foot
C.box(CH, -5.12, 0.98, 1.24, 1.34, -1.15, 1.15)
for s in (-1, 1):
    zf = s * 1.1
    # pressed access doors, standing 12 mm proud with 20 mm gaps between them: the gaps are the seams the light finds
    doors = [(-3.52, -2.04), (-2.0, -0.52), (-0.48, -0.09)]
    louvre = (-4.95, -3.58) if s < 0 else (-4.5, -3.58)
    for x0, x1 in doors:
        zbox(C, PAINT, x0, x1, 1.38, 2.54, zf, zf + s * 0.014)
        # recessed handle and a latch
        zbox(C, BLACK, x1 - 0.34, x1 - 0.16, 2.05, 2.11, zf + s * 0.014, zf + s * 0.03)
        zbox(C, STEEL, x1 - 0.12, x1 - 0.09, 1.95, 2.2, zf + s * 0.014, zf + s * 0.024)
        # hinges at its leading edge
        for y in (1.55, 2.35):
            C.tube(CH, (x0 + 0.03, y - 0.06, zf + s * 0.03), (x0 + 0.03, y + 0.06, zf + s * 0.03), 0.018, 8)
    # under the cab, a lower panel only
    zbox(C, PAINT, -0.05, 0.95, 1.38, 1.98, zf, zf + s * 0.014)
    zbox(C, BLACK, 0.6, 0.78, 1.62, 1.68, zf + s * 0.014, zf + s * 0.03)
    # the engine bay's air intake: a dark recess behind angled slats
    lx0, lx1 = louvre
    zbox(C, BLACK, lx0, lx1, 1.38, 2.54, zf, zf + s * 0.004)
    for k in range(14):
        y = 1.43 + k * 0.078
        bm_ = C.bm(CH)
        vs = bmesh.ops.create_cube(bm_, size=1.0)["verts"]
        bmesh.ops.transform(bm_, matrix=Matrix.Translation(((lx0 + lx1) / 2, y, zf + s * 0.03)) @ Matrix.Rotation(s * math.radians(35), 4, "X") @ Matrix.Diagonal((lx1 - lx0 - 0.04, 0.012, 0.07, 1)), verts=vs)
    zbox(C, CH, lx0 - 0.03, lx1 + 0.03, 1.35, 1.38, zf, zf + s * 0.06)
    zbox(C, CH, lx0 - 0.03, lx1 + 0.03, 2.54, 2.57, zf, zf + s * 0.06)
    if s > 0:
        # the ladder up to the engine deck, rear right: two stringers and seven treads
        for x in (-5.06, -4.6):
            C.tube(STEEL, (x, 1.3, 1.2), (x, 3.08, 1.2), 0.022, 8)
        for k in range(7):
            y = 1.42 + k * 0.26
            C.box(STEEL, -5.06, -4.6, y - 0.012, y + 0.012, 1.16, 1.27)
    # the stripe band: teal, a gap, a thin line
    zbox(C, ACCENT, -5.15, -0.06, 2.6, 2.73, zf, zf + s * 0.01)
    zbox(C, ACCENT, -5.15, -0.06, 2.77, 2.795, zf, zf + s * 0.01)
    zbox(C, ACCENT, -0.05, 1.0, 1.9, 1.95, zf + s * 0.014, zf + s * 0.02)
    # warning labels and reflectors
    zbox(C, DECAL, -0.3, -0.08, 2.2, 2.34, zf + s * 0.014, zf + s * 0.019)
    zbox(C, ORANGE, 0.75, 0.87, 1.42, 1.5, zf + s * 0.014, zf + s * 0.02)
    # the grab handles by the doors
    C.path(STEEL, [(-0.2, 1.6, zf + s * 0.015), (-0.2, 1.6, zf + s * 0.07), (-0.2, 2.3, zf + s * 0.07), (-0.2, 2.3, zf + s * 0.015)], 0.014, 6, soft=False)

# hydraulic and electrical runs along the frame, seen under the body
for s in (-1, 1):
    hose(C, [(-4.4, 1.12, s * 1.04), (-2.5, 1.1, s * 1.04), (-0.5, 1.1, s * 1.04), (0.7, 1.0, s * 0.95)], 0.02)
    hose(C, [(-4.4, 1.17, s * 1.045), (-2.5, 1.15, s * 1.045), (-0.5, 1.15, s * 1.045), (0.7, 1.05, s * 0.95)], 0.014)

# ================================================================================================================
# grain tank: overhanging walls, folding extensions, rim, the auger turret
# ================================================================================================================
C.box(PAINT, TK_X0 - 0.1, TK_X1 + 0.1, 2.98, 3.06, -TK_Z - 0.08, TK_Z + 0.08)
for s in (-1, 1):
    # the overhang's sloped underside, from the housing out to the wall
    plate(C, PAINT, [(TK_X0 - 0.08, 2.86, s * 1.08), (TK_X1 + 0.08, 2.86, s * 1.08), (TK_X1 + 0.08, 3.02, s * (TK_Z + 0.04)), (TK_X0 - 0.08, 3.02, s * (TK_Z + 0.04))], 0.03)
    # side wall with two pressed ribs
    zbox(R, PAINT, TK_X0, TK_X1, 3.02, TK_TOP, s * (TK_Z - 0.03), s * (TK_Z + 0.03))
    for x in (TK_X0 + 0.85, TK_X0 + 1.75):
        zbox(C, PAINT, x - 0.05, x + 0.05, 3.06, TK_TOP - 0.04, s * (TK_Z + 0.03), s * (TK_Z + 0.055))
    # the folding extensions: two panels a side, hinged at the wall top, leaning out; and their hinges
    for x0, x1 in ((TK_X0, (TK_X0 + TK_X1) / 2 - 0.02), ((TK_X0 + TK_X1) / 2 + 0.02, TK_X1)):
        lean = 0.32
        plate(C, PAINT, [(x0, TK_TOP + 0.02, s * (TK_Z + 0.02)), (x1, TK_TOP + 0.02, s * (TK_Z + 0.02)),
                         (x1, TK_TOP + 0.6, s * (TK_Z + 0.02 + lean)), (x0, TK_TOP + 0.6, s * (TK_Z + 0.02 + lean))], 0.028)
        for x in (x0 + 0.15, x1 - 0.15):
            C.tube(CH, (x - 0.06, TK_TOP + 0.02, s * (TK_Z + 0.03)), (x + 0.06, TK_TOP + 0.02, s * (TK_Z + 0.03)), 0.022, 8)
        # a stiffening lip along the top edge
        C.tube(PAINT, (x0, TK_TOP + 0.6, s * (TK_Z + 0.02 + lean)), (x1, TK_TOP + 0.6, s * (TK_Z + 0.02 + lean)), 0.022, 8)
# front and rear walls and their extension flaps
for x, d in ((TK_X0, -1), (TK_X1, 1)):
    zbox(R, PAINT, x - 0.03, x + 0.03, 3.02, TK_TOP, -TK_Z, TK_Z)
    plate(C, PAINT, [(x, TK_TOP + 0.02, -TK_Z), (x, TK_TOP + 0.02, TK_Z), (x + d * 0.2, TK_TOP + 0.48, TK_Z + 0.25), (x + d * 0.2, TK_TOP + 0.48, -TK_Z - 0.25)], 0.028)
# graphite rim along the top of the walls
for s in (-1, 1):
    C.box(CH, TK_X0 - 0.04, TK_X1 + 0.04, TK_TOP - 0.05, TK_TOP + 0.01, s * TK_Z - 0.05, s * TK_Z + 0.05)
for x in (TK_X0, TK_X1):
    C.box(CH, x - 0.05, x + 0.05, TK_TOP - 0.05, TK_TOP + 0.01, -TK_Z - 0.04, TK_Z + 0.04)
C.box(BLACK, TK_X0 + 0.04, TK_X1 - 0.04, 3.0, 3.06, -TK_Z + 0.05, TK_Z - 0.05)  # floor
# the fill auger's outlet at the tank's rear, inside, where the heap peaks
C.tube(CH, (TK_X0 + 0.15, 2.9, 0.0), (TK_X0 + 0.45, 3.55, 0.0), 0.16, 14)
C.tube(CH, (TK_X0 + 0.45, 3.55, 0.0), (TK_X0 + 0.62, 3.6, 0.0), 0.17, 14)
# the turret the auger swings on: a stout column up the tank's rear corner, a gearbox at its top
C.tube(CH, (AUG_X, 2.2, AUG_Z), (AUG_X, AUG_Y - 0.22, AUG_Z), 0.25, 18)
C.box(CH, AUG_X - 0.32, AUG_X + 0.32, 2.15, 2.32, AUG_Z - 0.3, AUG_Z + 0.3)
C.tube(CH, (AUG_X, AUG_Y - 0.26, AUG_Z), (AUG_X, AUG_Y - 0.2, AUG_Z), 0.3, 22)
C.tube(STEEL, (AUG_X + 0.25, 2.5, AUG_Z - 0.2), (AUG_X + 0.25, AUG_Y - 0.3, AUG_Z - 0.2), 0.035, 8)  # the swing ram
# the cradle the stowed tube rests in, at the front left
C.tube(STEEL, (1.05, 2.25, -1.5), (1.05, 3.33, -1.62), 0.04, 8)
C.box(STEEL, 0.9, 1.2, 3.33, 3.4, -1.9, -1.4)
C.box(RUBBER, 0.93, 1.17, 3.4, 3.43, -1.85, -1.45)

# ================================================================================================================
# engine compartment: deck, hood, rotary screen housing, exhaust, air pre-cleaner, railing
# ================================================================================================================
xsection(C, PAINT, [(-1.1, 3.02), (1.1, 3.02), (1.1, 3.52), (0.88, 3.74), (-0.88, 3.74), (-1.1, 3.52)], -5.2, -2.85, model=R)
C.box(CH, -5.2, -2.85, 3.0, 3.06, -1.13, 1.13)
for x in (-4.6, -3.5):  # the hood's service seams and its catches
    C.box(BLACK, x, x + 0.02, 3.3, 3.75, -1.12, 1.12)
for s in (-1, 1):
    zbox(C, STEEL, -4.2, -4.12, 3.35, 3.45, s * 1.1, s * 1.125)
    # a grille in each upper flank
    zbox(C, BLACK, -3.3, -2.95, 3.12, 3.45, s * 1.1, s * 1.105)
    for k in range(5):
        zbox(C, CH, -3.32, -2.93, 3.15 + k * 0.065, 3.17 + k * 0.065, s * 1.1, s * 1.125)
# rotary screen: its housing ring and the dark drum below the turning screen
C.tube(CH, (SCREEN_X, 3.74, 0), (SCREEN_X, SCREEN_Y - 0.05, 0), SCREEN_R + 0.12, 40)
C.tube(BLACK, (SCREEN_X, SCREEN_Y - 0.06, 0), (SCREEN_X, SCREEN_Y - 0.03, 0), SCREEN_R + 0.04, 40)
for k in range(4):  # the wiper arm brackets round it
    a = k * math.pi / 2 + 0.4
    C.box(CH, SCREEN_X + math.cos(a) * (SCREEN_R + 0.1) - 0.05, SCREEN_X + math.cos(a) * (SCREEN_R + 0.1) + 0.05, 3.74, 3.86, math.sin(a) * (SCREEN_R + 0.1) - 0.05, math.sin(a) * (SCREEN_R + 0.1) + 0.05)
# exhaust: the stack, its heat guard, the rain-cap lip
ex = Vector((-3.25, 3.7, 0.78))
C.tube(STEEL, ex, (ex.x, 4.32, ex.z), 0.085, 16)
C.tube(CH, (ex.x, 3.74, ex.z), (ex.x, 4.05, ex.z), 0.11, 16)
C.tube(BLACK, (ex.x, 4.32, ex.z), (ex.x + 0.04, 4.38, ex.z), 0.095, 16)
# air pre-cleaner: a drum on a stalk with a dust cap
air = Vector((-3.25, 3.7, -0.7))
C.tube(CH, air, (air.x, 3.9, air.z), 0.1, 14)
C.tube(CH, (air.x, 3.9, air.z), (air.x, 4.12, air.z), 0.21, 22)
C.tube(BLACK, (air.x, 4.12, air.z), (air.x, 4.16, air.z), 0.23, 22)
C.tube(BLACK, (air.x, 3.96, air.z), (air.x, 4.06, air.z), 0.215, 22)
# railings round the engine deck
rail(C, STEEL, [(-5.12, 3.75, 1.06), (-3.0, 3.75, 1.06)], 0.95)
rail(C, STEEL, [(-5.12, 3.75, -1.06), (-3.6, 3.75, -1.06)], 0.95)
rail(C, STEEL, [(-5.14, 3.75, -1.06), (-5.14, 3.75, 1.06)], 0.95)

# ================================================================================================================
# rear: chopper, spreader deck, lamps, reflectors, the slow-vehicle sign, number plate
# ================================================================================================================
side(C, CH, [(-5.75, 0.9), (-5.0, 0.9), (-5.0, 1.74), (-5.4, 1.66), (-5.75, 1.35)], -0.95, 0.95, model=R)
C.box(BLACK, -5.79, -5.74, 0.95, 1.3, -0.88, 0.88)  # the chopper's mouth
for k in range(7):  # the counter-knife bank seen in the mouth
    z = -0.75 + k * 0.25
    C.box(STEEL, -5.78, -5.72, 0.95, 1.0, z - 0.03, z + 0.03)
# the spreader deck the discs hang under, and the deflector fins on it
C.box(CH, -6.0, -5.0, 0.8, 0.86, -0.98, 0.98)
for s in (-1, 1):
    plate(C, CH, [(-6.0, 0.86, s * 0.98), (-5.1, 0.86, s * 0.98), (-5.1, 0.66, s * 1.0), (-6.0, 0.66, s * 1.06)], 0.02)
    for k in range(3):
        z = s * (0.25 + k * 0.25)
        C.box(CH, -5.98, -5.45, 0.74, 0.8, z - 0.008, z + 0.008)
    # the disc drives on top of the deck
    C.tube(BLACK, (-5.5, 0.86, s * 0.47), (-5.5, 1.0, s * 0.47), 0.09, 12)
# rear wall of the body and engine bay: lamps, reflectors, number plate, sign
C.box(PAINT, -5.22, -5.15, 1.3, 3.0, -1.12, 1.12)
for s in (-1, 1):
    # combination lamp clusters: a dark housing with tail, indicator and reflector
    zbox(C, BLACK, -5.25, -5.2, 2.36, 2.8, s * 0.85, s * 1.07)
    zbox(C, TAIL, -5.265, -5.24, 2.6, 2.76, s * 0.88, s * 1.04)
    zbox(C, ORANGE, -5.265, -5.24, 2.4, 2.52, s * 0.88, s * 1.04)
    # the rear work lamps, high up
    zbox(C, BLACK, -5.27, -5.2, 3.26, 3.46, s * 0.54, s * 0.86)
    zbox(C, LAMP, -5.28, -5.26, 3.29, 3.43, s * 0.57, s * 0.83)
    # red reflectors low on the chopper corners
    zbox(C, TAIL, -5.77, -5.75, 1.42, 1.52, s * 0.72, s * 0.9)
smv = C.bm(ORANGE)
tri = [bmesh.ops.create_vert(smv, co=(-5.235, 1.9 + y, z))["vert"][0] for z, y in ((-0.18, 0.0), (0.18, 0.0), (0.0, 0.31))]
tri2 = [bmesh.ops.create_vert(smv, co=(-5.25, 1.9 + y, z))["vert"][0] for z, y in ((-0.18, 0.0), (0.18, 0.0), (0.0, 0.31))]
smv.faces.new(tri)
smv.faces.new(tri2[::-1])
for i in range(3):
    smv.faces.new((tri[i], tri2[i], tri2[(i + 1) % 3], tri[(i + 1) % 3]))
C.box(DECAL, -5.24, -5.225, 1.45, 1.6, -0.26, 0.26)  # number plate
C.box(BLACK, -5.245, -5.235, 1.49, 1.56, -0.2, 0.2)
# fire extinguisher by the cab steps, in its bracket
C.tube(TAIL, (-0.1, 2.27, -1.3), (-0.1, 2.75, -1.3), 0.075, 14)
C.tube(BLACK, (-0.1, 2.75, -1.3), (-0.1, 2.82, -1.3), 0.03, 8)
C.box(STEEL, -0.16, -0.04, 2.4, 2.44, -1.38, -1.22)

# ================================================================================================================
# running gear: crawler tracks, axles, final drives, the steering rear axle
# ================================================================================================================
def belt_loop(n=120):
    """The crawler's belt path (two idlers TR_LEN apart, centres at y = TR_R), counter-clockwise from the bottom."""
    L, r = TR_LEN, TR_R
    straight = L
    arc = math.pi * r
    total = 2 * straight + 2 * arc
    pts = []
    for i in range(n):
        s = i / n * total
        if s < straight:
            p, nn = (-L / 2 + s, 0.0), (0.0, -1.0)
        elif s < straight + arc:
            a = -math.pi / 2 + (s - straight) / r
            p, nn = (L / 2 + math.cos(a) * r, r + math.sin(a) * r), (math.cos(a), math.sin(a))
        elif s < 2 * straight + arc:
            p, nn = (L / 2 - (s - straight - arc), 2 * r), (0.0, 1.0)
        else:
            a = math.pi / 2 + (s - 2 * straight - arc) / r
            p, nn = (-L / 2 + math.cos(a) * r, r + math.sin(a) * r), (math.cos(a), math.sin(a))
        pts.append((p, nn))
    return pts


loop = belt_loop()
for s in (-1, 1):
    z = s * TR_Z
    # the belt: carcass between the path and 70 mm out, its edges rounded, a moulded groove down its middle
    bm = C.bm(P + "rubber", soft=True)
    t = 0.07
    sec = [(0.0, -TR_W / 2 + 0.02), (0.012, -TR_W / 2), (t - 0.012, -TR_W / 2), (t, -TR_W / 2 + 0.02), (t, -0.02), (t - 0.008, -0.01),
           (t - 0.008, 0.01), (t, 0.02), (t, TR_W / 2 - 0.02), (t - 0.012, TR_W / 2), (0.012, TR_W / 2), (0.0, TR_W / 2 - 0.02)]
    rings = []
    for (px, py), (nx, ny) in loop:
        rings.append([bm.verts.new((px + nx * o, py + ny * o, z + w)) for o, w in sec])
    k_ = len(sec)
    for i in range(len(rings)):
        r0, r1 = rings[i], rings[(i + 1) % len(rings)]
        for j in range(k_):
            bm.faces.new((r0[j], r0[(j + 1) % k_], r1[(j + 1) % k_], r1[j]))
    # inner guide horns (between the twin idlers), on the bottom and top runs
    for x in [-0.95 + 0.21 * k for k in range(10)]:
        C.box(RUBBER, x - 0.04, x + 0.04, 0.0, 0.09, z - 0.04, z + 0.04)
        C.box(RUBBER, x - 0.04, x + 0.04, 2 * TR_R - 0.09, 2 * TR_R, z - 0.04, z + 0.04)
    # idlers: twin wheels each end, rubber-tyred, on a dished steel centre with its bolts
    for x in (-TR_LEN / 2, TR_LEN / 2):
        for dz in (-0.2, 0.2):
            zc = z + dz
            cyl_z(C, RUBBER, x, TR_R, zc - 0.13, zc + 0.13, TR_R - 0.005, 40)
            cyl_z(C, RIM, x, TR_R, zc - 0.135, zc + 0.135, TR_R - 0.09, 36)
            for f in (-1, 1):
                cyl_z(C, RIM, x, TR_R, zc + f * 0.135, zc + f * 0.15, 0.17, 24)
                for k in range(8):
                    a = 2 * math.pi * k / 8
                    cyl_z(C, STEEL, x + math.cos(a) * 0.12, TR_R + math.sin(a) * 0.12, zc + f * 0.15, zc + f * 0.17, 0.018, 6)
                for k in range(6):  # lightening holes read as dark dimples
                    a = 2 * math.pi * (k + 0.5) / 6
                    cyl_z(C, BLACK, x + math.cos(a) * 0.29, TR_R + math.sin(a) * 0.29, zc + f * 0.135, zc + f * 0.14, 0.06, 12)
    # mid rollers: three twin bogies under the frame
    for x in (-0.52, 0.0, 0.52):
        for dz in (-0.2, 0.2):
            cyl_z(C, RUBBER, x, 0.24, z + dz - 0.1, z + dz + 0.1, 0.22, 28)
            cyl_z(C, RIM, x, 0.24, z + dz - 0.105, z + dz + 0.105, 0.14, 24)
        C.box(CH, x - 0.2, x + 0.2, 0.2, 0.36, z - 0.07, z + 0.07)  # bogie arm between the twins
    # the frame: a box beam between the idlers, gussets up to the axle, the tensioner ram
    C.box(CH, -TR_LEN / 2 + 0.15, TR_LEN / 2 - 0.15, 0.38, 0.66, z - 0.075, z + 0.075)
    side(C, CH, [(-0.7, 0.62), (0.7, 0.62), (0.32, 0.98), (-0.32, 0.98)], z - s * 0.06, z - s * 0.2)
    C.tube(STEEL, (0.35, 0.56, z), (TR_LEN / 2 - 0.12, TR_R, z), 0.04, 10)
    C.tube(CH, (0.1, 0.56, z), (0.5, 0.56, z), 0.075, 12)
    # the mudguard over the front idler, and a short one at the rear
    for x0, a0, a1 in ((TR_LEN / 2, 0.25, 1.8), (-TR_LEN / 2, math.pi - 1.4, math.pi - 0.3)):
        arc_o = [(x0 + math.cos(a0 + (a1 - a0) * k / 14) * (TR_R + 0.2), TR_R + math.sin(a0 + (a1 - a0) * k / 14) * (TR_R + 0.2)) for k in range(15)]
        arc_i = [(x0 + math.cos(a0 + (a1 - a0) * k / 14) * (TR_R + 0.15), TR_R + math.sin(a0 + (a1 - a0) * k / 14) * (TR_R + 0.15)) for k in range(15)]
        side(C, CH, arc_o + arc_i[::-1], z - TR_W / 2 - 0.05, z + TR_W / 2 + 0.05)
    # the final drive: a big round housing between the axle and the track
    C.tube(CH, (0.0, 0.67, s * 0.98), (0.0, 0.67, s * 1.14), 0.3, 28)
    for k in range(12):
        a = 2 * math.pi * k / 12
        C.tube(STEEL, (math.cos(a) * 0.25, 0.67 + math.sin(a) * 0.25, s * 1.14), (math.cos(a) * 0.25, 0.67 + math.sin(a) * 0.25, s * 1.16), 0.02, 6)
    # rear steering knuckle and its tie rod
    zk = s * (RW_Z - RW_W / 2 - 0.14)
    C.box(CH, -WHEELBASE - 0.15, -WHEELBASE + 0.15, 0.55, 0.95, zk - 0.12, zk + 0.12)
    C.tube(STEEL, (-WHEELBASE + 0.25, 0.72, zk), (-WHEELBASE + 0.25, 0.72, 0.0), 0.03, 8)
    C.tube(STEEL, (-WHEELBASE - 0.05, 0.98, s * 0.4), (-WHEELBASE + 0.2, 0.8, zk), 0.035, 10)  # steering ram
C.box(CH, -0.38, 0.38, 0.42, 0.92, -1.0, 1.0)  # front drive axle housing
C.tube(CH, (0.0, 0.67, -0.98), (0.0, 0.67, 0.98), 0.3, 24)
C.box(CH, -WHEELBASE - 0.18, -WHEELBASE + 0.18, 0.62, 0.86, -(RW_Z - RW_W / 2 - 0.26), RW_Z - RW_W / 2 - 0.26)  # steering axle
C.box(CH, -WHEELBASE - 0.25, -WHEELBASE + 0.25, 0.86, 0.98, -0.3, 0.3)  # its pivot block

# ================================================================================================================
# feeder house and cab
# ================================================================================================================
side(C, PAINT, [(0.95, 1.02), (3.5, 0.34), (3.5, 1.14), (0.95, 2.08)], -0.75, 0.75, model=R)
for k in range(5):  # pressed ribs round the feeder
    x0 = 1.25 + k * 0.45
    y0 = 1.02 + (0.34 - 1.02) * (x0 - 0.95) / 2.55
    y1 = 2.08 + (1.14 - 2.08) * (x0 - 0.95) / 2.55
    side(C, CH, [(x0, y0 - 0.02), (x0 + 0.06, y0 - 0.036), (x0 + 0.06, y1 - 0.016), (x0, y1 + 0.0)], -0.77, 0.77)
C.box(CH, 3.3, 3.52, 0.3, 1.2, -0.85, 0.85)  # the face plate the header hangs on
for s in (-1, 1):
    # lift rams: barrel and chromed rod, with their hoses
    C.tube(CH, (0.55, 0.78, s * 0.66), (1.9, 0.86, s * 0.66), 0.075, 14)
    C.tube(STEEL, (1.9, 0.86, s * 0.66), (2.7, 0.92, s * 0.66), 0.042, 12)
    C.tube(CH, (2.7, 0.92, s * 0.66), (2.82, 0.93, s * 0.66), 0.06, 12)
    hose(C, [(0.6, 0.88, s * 0.62), (0.9, 1.15, s * 0.7), (1.6, 1.15, s * 0.78), (2.6, 1.0, s * 0.78)], 0.016)
    hose(C, [(1.1, 2.0, s * 0.55), (2.2, 1.6, s * 0.6), (3.35, 1.18, s * 0.62)], 0.018)
    hose(C, [(1.1, 2.03, s * 0.5), (2.2, 1.64, s * 0.54), (3.35, 1.22, s * 0.56)], 0.014)

# cab: base, glass panes between slim pillars, the door, roof with its lamp bar
CX0, CX1, CZ = -0.05, 2.15, 1.01
GY0, GY1 = 2.45, 3.72
FX0, FX1 = 2.12, 1.88  # the windscreen's foot and top (it leans out at the bottom)
C.box(PAINT, CX0, CX1, 2.05, GY0, -CZ, CZ)
C.box(CH, CX0 + 0.02, CX1 - 0.02, 2.02, 2.06, -CZ + 0.02, CZ - 0.02)
# glass: windscreen, two sides (front part curves into the screen), rear
plate(C, WINDOW, [(FX0, GY0 + 0.03, -CZ + 0.05), (FX0, GY0 + 0.03, CZ - 0.05), (FX1, GY1 - 0.02, CZ - 0.05), (FX1, GY1 - 0.02, -CZ + 0.05)], 0.016)
for s in (-1, 1):
    plate(C, WINDOW, [(0.05, GY0 + 0.03, s * (CZ - 0.01)), (2.08, GY0 + 0.03, s * (CZ - 0.01)), (1.85, GY1 - 0.02, s * (CZ - 0.01)), (0.05, GY1 - 0.02, s * (CZ - 0.01))], 0.016)
plate(C, WINDOW, [(CX0 + 0.01, GY0 + 0.35, -CZ + 0.06), (CX0 + 0.01, GY0 + 0.35, CZ - 0.06), (CX0 + 0.01, GY1 - 0.02, CZ - 0.06), (CX0 + 0.01, GY1 - 0.02, -CZ + 0.06)], 0.016)
C.box(PAINT, CX0 - 0.02, CX0 + 0.03, GY0, GY0 + 0.35, -CZ, CZ)
for s in (-1, 1):
    # pillars: A (leaning with the screen), B (the door's hinge post), C at the rear corner
    C.tube(BLACK, (FX0, GY0, s * CZ), (FX1, GY1, s * CZ), 0.042, 10)
    C.tube(BLACK, (1.0, GY0, s * CZ), (1.0, GY1, s * CZ), 0.03, 8)
    C.tube(BLACK, (CX0 + 0.02, GY0, s * CZ), (CX0 + 0.02, GY1, s * CZ), 0.042, 10)
    C.box(BLACK, CX0, FX0, GY0 - 0.02, GY0 + 0.04, s * CZ - 0.03, s * CZ + 0.03)
    # mirrors: arm off the A pillar, housing, and the glass
    C.path(BLACK, [(1.98, 3.4, s * CZ), (2.05, 3.42, s * 1.3), (2.08, 3.38, s * 1.58)], 0.022, 8, soft=False)
    zbox(C, BLACK, 1.98, 2.1, 2.92, 3.42, s * 1.33, s * 1.63)
    zbox(C, GLASS, 1.965, 1.98, 2.95, 3.39, s * 1.35, s * 1.61)
    # headlights in the cab's front base, indicators beside them
    zbox(C, BLACK, 2.12, 2.17, 2.18, 2.4, s * 0.52, s * 0.88)
    zbox(C, LAMP, 2.165, 2.18, 2.21, 2.37, s * 0.55, s * 0.85)
    zbox(C, AMBER, 2.16, 2.18, 2.12, 2.19, s * 0.85, s * 0.98)
# inside: floor mat, the seat on its suspension, steering column and wheel, the right-hand armrest console
# with its terminal, the dash under the screen
C.box(BLACK, 0.0, 2.08, GY0, GY0 + 0.02, -0.95, 0.95)
C.box(CH, 0.78, 1.18, GY0, GY0 + 0.3, -0.2, 0.2)
C.box(BLACK, 0.72, 1.28, GY0 + 0.3, GY0 + 0.42, -0.28, 0.28)
plate(C, BLACK, [(0.66, GY0 + 0.42, -0.27), (0.66, GY0 + 0.42, 0.27), (0.56, GY0 + 1.05, 0.25), (0.56, GY0 + 1.05, -0.25)], 0.12)
C.box(BLACK, 0.52, 0.62, GY0 + 1.05, GY0 + 1.2, -0.14, 0.14)
C.tube(BLACK, (1.85, GY0, 0.0), (1.62, GY0 + 0.6, 0.0), 0.05, 10)
C.tube(BLACK, (1.6, GY0 + 0.62, 0.0), (1.56, GY0 + 0.66, 0.0), 0.2, 20)
C.box(CH, 0.8, 1.55, GY0 + 0.3, GY0 + 0.48, 0.3, 0.55)
C.box(BLACK, 1.05, 1.5, GY0 + 0.48, GY0 + 0.52, 0.34, 0.52)
C.tube(CH, (1.52, GY0 + 0.48, 0.48), (1.62, GY0 + 0.75, 0.55), 0.025, 6)
plate(C, BLACK, [(1.62, GY0 + 0.72, 0.44), (1.62, GY0 + 0.72, 0.68), (1.56, GY0 + 0.95, 0.68), (1.56, GY0 + 0.95, 0.44)], 0.04)
C.box(CH, 1.9, 2.1, GY0, GY0 + 0.22, -0.9, 0.9)
# the wipers parked on the screen
C.path(BLACK, [(2.1, 2.52, -0.35), (2.0, 3.0, -0.25), (1.95, 3.25, -0.2)], 0.008, 4, soft=False)
C.path(BLACK, [(2.1, 2.52, 0.35), (2.0, 3.0, 0.45), (1.95, 3.25, 0.5)], 0.008, 4, soft=False)
# the door on the left (it opens onto the platform): its seal line, the handle, the hinges
C.box(BLACK, 1.0, 1.02, GY0, GY1, -CZ - 0.02, -CZ + 0.02)
C.box(STEEL, 0.15, 0.22, 2.9, 3.1, -CZ - 0.035, -CZ - 0.015)
# the roof: rounded shell overhanging the glass, a visor at the front with the work-lamp bar, the GNSS dome
side(C, ROOF, [(-0.15, 3.72), (2.26, 3.72), (2.42, 3.8), (2.42, 3.88), (2.2, 3.92), (-0.1, 3.92), (-0.18, 3.85)], -CZ - 0.11, CZ + 0.11, model=R)
for k in range(6):
    z = -0.9 + k * 0.36
    C.box(BLACK, 2.34, 2.43, 3.79, 3.89, z - 0.12, z + 0.12)
    C.box(LAMP, 2.425, 2.44, 3.805, 3.875, z - 0.1, z + 0.1)
dome = C.bm(ROOF, soft=True)
r_ = bmesh.ops.create_uvsphere(dome, u_segments=20, v_segments=8, radius=0.17)
bmesh.ops.delete(dome, geom=[v for v in r_["verts"] if v.co.z < -1e-4], context="VERTS")
bmesh.ops.transform(dome, matrix=Matrix.Translation((0.6, 3.92, 0.0)) @ Matrix.Rotation(-math.pi / 2, 4, "X") @ Matrix.Diagonal((1, 1, 0.55, 1)), verts=dome.verts[:])
C.tube(BLACK, (0.3, 3.92, 0.6), (0.3, 4.3, 0.6), 0.008, 5)  # the radio whip
for x, y, z in BEACONS:  # beacon bases (the code draws the turning lamps)
    C.tube(CH, (x, 3.92, z), (x, y - 0.09, z), 0.07, 14)
# the cab's air intake filter housing on the roof's rear
C.box(CH, -0.1, 0.35, 3.92, 4.0, -0.5, 0.5)
# operator platform with its grating, the rail, and the ladder down in front of the left track
C.box(CH, -0.5, 2.2, 2.15, 2.24, -1.44, -1.0)
for k in range(13):
    x = -0.45 + k * 0.205
    C.box(BLACK, x, x + 0.13, 2.235, 2.245, -1.4, -1.06)
rail(C, STEEL, [(-0.45, 2.24, -1.43), (2.15, 2.24, -1.43)], 0.98)
top, bottom = Vector((1.85, 2.2, 0)), Vector((2.32, 0.42, 0))
for z in (-1.18, -1.58):
    C.tube(STEEL, (top.x, top.y + 1.0, z), (top.x, top.y, z), 0.022, 8)  # the handholds up past the deck
    C.tube(STEEL, (top.x, top.y, z), (bottom.x, bottom.y, z), 0.03, 8)
for k in range(7):
    q = bottom.lerp(top, k / 6)
    C.box(STEEL, q.x - 0.1, q.x + 0.1, q.y - 0.018, q.y + 0.018, -1.58, -1.18)

# ================================================================================================================
# the 12.2 m draper header
# ================================================================================================================
half = HEAD_W / 2
C.box(CH, 3.3, 3.62, 0.32, 1.3, -half, half)  # back sheet
C.tube(PAINT, (3.43, 1.38, -half), (3.43, 1.38, half), 0.11, 20)  # top beam, a big round tube
C.tube(ACCENT, (3.43, 1.38, -half - 0.002), (3.43, 1.38, -half + 0.4), 0.113, 20)
C.tube(ACCENT, (3.43, 1.38, half - 0.4), (3.43, 1.38, half + 0.002), 0.113, 20)
C.box(CH, 3.55, CUT_X, 0.1, 0.17, -half, half)  # deck
# the frame's diagonal braces behind the back sheet, and the transport hitch
for k in range(9):
    z = -half + 0.5 + k * (HEAD_W - 1.0) / 8
    C.tube(CH, (3.3, 1.3, z), (3.0, 0.5, z), 0.045, 8)
    C.tube(CH, (3.0, 0.5, z), (3.3, 0.32, z), 0.045, 8)
# draper belts: two side belts running in to the centre, black with ribbed slats, and the feed belt across the middle
for s in (-1, 1):
    zc = s * (0.95 + (half - 1.0) / 2)
    C.box(RUBBER, 3.62, CUT_X - 0.12, 0.17, 0.2, zc - (half - 1.0) / 2, zc + (half - 1.0) / 2)
    z = 1.1
    while z < half - 0.1:
        C.box(BLACK, 3.64, CUT_X - 0.14, 0.2, 0.235, s * z - 0.02, s * z + 0.02)
        z += 0.3
C.box(RUBBER, 3.62, CUT_X - 0.12, 0.16, 0.19, -0.92, 0.92)
# the feed auger above the centre belt: drum and flighting
C.tube(CH, (3.86, 0.5, -0.92), (3.86, 0.5, 0.92), 0.14, 18)
fl = []
for i in range(90):
    t = i / 89
    a = t * 2 * math.pi * 5.5
    fl.append((3.86 + math.cos(a) * 0.21, 0.5 + math.sin(a) * 0.21, -0.9 + t * 1.8))
C.path(STEEL, fl, 0.016, 5, soft=False)
# cutterbar: the bar, the knife, and a guard every 76 mm (a real 3-inch pitch)
C.box(STEEL, CUT_X - 0.07, CUT_X + 0.03, 0.1, 0.15, -half, half)
C.box(BLACK, CUT_X - 0.1, CUT_X - 0.06, 0.12, 0.17, -half, half)
gb = C.bm(STEEL)
n_g = int(HEAD_W / 0.076)
for k in range(n_g):
    z = -half + (k + 0.5) * HEAD_W / n_g
    prof = [(CUT_X - 0.02, 0.1), (CUT_X + 0.12, 0.118), (CUT_X + 0.13, 0.127), (CUT_X - 0.02, 0.152)]
    a = [gb.verts.new((x, y, z - 0.014)) for x, y in prof]
    # the guard tapers to its point
    a = [gb.verts.new((x, y, z - (0.014 if i not in (1, 2) else 0.004))) for i, (x, y) in enumerate(prof)]
    b = [gb.verts.new((x, y, z + (0.014 if i not in (1, 2) else 0.004))) for i, (x, y) in enumerate(prof)]
    for i in range(4):
        gb.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    gb.faces.new(a[::-1])
    gb.faces.new(b)
# skid shoes underneath
z = -half + 1
while z < half:
    C.box(CH, 3.7, CUT_X - 0.1, 0.02, 0.1, z - 0.09, z + 0.09)
    z += 2.4
# the ends: side sheets, the crop dividers with their noses and rods, gauge wheels behind
for s in (-1, 1):
    z = s * (half + 0.04)
    side(C, PAINT, [(3.25, 0.1), (CUT_X, 0.1), (CUT_X + 0.55, 0.28), (4.65, 0.98), (3.85, 1.48), (3.25, 1.5)], z - 0.04, z + 0.04, model=R)
    side(C, PAINT, [(CUT_X - 0.2, 0.1), (CUT_X + 0.78, 0.18), (CUT_X + 0.82, 0.24), (CUT_X - 0.2, 0.58)], z - s * 0.2, z + s * 0.12, model=R)
    C.tube(ORANGE, (CUT_X + 0.62, 0.21, z - s * 0.04), (CUT_X + 0.84, 0.2, z - s * 0.04), 0.045, 10, r1=0.012)
    C.tube(STEEL, (CUT_X + 0.1, 0.5, z), (CUT_X + 0.98, 1.05, z - s * 0.15), 0.018, 6)
    # reflector and warning stripes on the end sheet
    zbox(C, ORANGE, 3.35, 3.75, 0.9, 1.05, z + s * 0.04, z + s * 0.046)
    zbox(C, TAIL, 3.35, 3.5, 0.72, 0.82, z + s * 0.04, z + s * 0.046)
    # gauge wheel on its arm
    C.tube(CH, (3.3, 0.45, s * (half - 0.6)), (3.0, 0.28, s * (half - 0.6)), 0.045, 10)
    cyl_z(C, RUBBER, 2.95, 0.24, s * (half - 0.6) - 0.08, s * (half - 0.6) + 0.08, 0.24, 24)
    cyl_z(C, RIM, 2.95, 0.24, s * (half - 0.6) - 0.085, s * (half - 0.6) + 0.085, 0.13, 18)
# reel support arms (each end, each side of the feeder) with their lift and fore-aft rams
for zz in (-half + 0.2, -0.95, 0.95, half - 0.2):
    a, b = Vector((3.42, 1.45, zz)), Vector((REEL_X, REEL_Y, zz))
    d = b - a
    C.tube(CH, a, b + d.normalized() * 0.15, 0.058, 10)
    C.tube(CH, (3.45, 0.95, zz + 0.09), (3.82, 1.25, zz + 0.09), 0.045, 10)
    C.tube(STEEL, (3.82, 1.25, zz + 0.09), (4.0, 1.39, zz + 0.09), 0.025, 8)
    hose(C, [(3.4, 1.45, zz + 0.12), (3.9, 1.48, zz + 0.12), (4.3, 1.36, zz + 0.12)], 0.012)
    C.box(CH, REEL_X - 0.08, REEL_X + 0.08, REEL_Y - 0.08, REEL_Y + 0.08, zz - 0.06, zz + 0.06)  # bearing block
# hoses along the top beam to the reel and the ends
for dy in (0.0, 0.04):
    hose(C, [(3.32, 1.38 + dy, -half + 0.3), (3.32, 1.38 + dy, -1.0), (3.32, 1.4 + dy, 1.0), (3.32, 1.38 + dy, half - 0.3)], 0.013)

# ================================================================================================================
# moving parts, each in its own frame
# ================================================================================================================
# rear wheels: axle along z, about the wheel centre
lug_tyre(C.hard, "rear.tyre", "rear.rim", RW_R, RW_W, 20, 0.62, sides=72)

# one chevron lug of the crawler belt, its base at the origin standing up along +y (instanced round the belt)
lug = "front.lug"
for s in (-1, 1):
    bm_ = C.bm(lug)
    prof = [(-0.035, 0.0), (0.035, 0.0), (0.022, 0.05), (-0.022, 0.05)]
    L = TR_W * 0.48
    m = Matrix.Translation((0, 0, s * TR_W * 0.23)) @ Matrix.Rotation(s * 0.5, 4, "Y")
    a = [bm_.verts.new(m @ Vector((x, y, -L / 2))) for x, y in prof]
    b = [bm_.verts.new(m @ Vector((x, y, L / 2))) for x, y in prof]
    for i in range(4):
        bm_.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bm_.faces.new(a[::-1])
    bm_.faces.new(b)



def export(name, obs):
    # the pack replaces the code-built model's leaves entirely (see src/real/realize.ts)
    bpy.context.scene["whole"] = 1
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.select_set(True)
    path = os.path.join(out, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=False, export_apply=False, export_materials="NONE",
                              export_normals=True, export_texcoords=False, export_animations=False, export_skins=False, export_morph=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_extras=True)
    print(f"[combine] {name}: {lib.tris(obs)} tris: " + ", ".join(f"{o.name}={lib.tris([o])}" for o in obs), flush=True)
    for ob in obs:
        bpy.data.objects.remove(ob, do_unlink=True)


body = C.finish()
# the static body darkens itself; the wheels and lugs each on their own
main = [o for o in body if o.name.startswith("parts__")]
loose = [o for o in body if not o.name.startswith("parts__")]
lib.bake_occlusion(main, rays=18, reach=1.4)
for o in loose:
    lib.bake_occlusion([o], ground=False, rays=12, reach=0.5, extra=[w for w in loose if w is not o and w.name.split("__")[0] == o.name.split("__")[0]])
export("combine", body)

# the reel, about its own centre, axle along z
RL = Combo("combineReel")
rh = HEAD_W / 2 - 0.25
RL.tube("chassis", (0, 0, -rh), (0, 0, rh), 0.085, 16)
for zz in (-rh + 0.1, -rh / 2, 0.0, rh / 2, rh - 0.1):
    RL.tube("chassis", (0, 0, zz - 0.03), (0, 0, zz + 0.03), 0.16, 12)  # spider hub
    for b in range(6):
        a = (b / 6) * math.pi * 2
        RL.tube("chassis", (0, 0, zz), (math.cos(a) * REEL_R, math.sin(a) * REEL_R, zz), 0.022, 6)
for b in range(6):
    a = (b / 6) * math.pi * 2
    bx, by = math.cos(a) * REEL_R, math.sin(a) * REEL_R
    RL.tube("paint", (bx, by, -rh), (bx, by, rh), 0.035, 10)
    zz = -rh + 0.08
    while zz < rh:
        tip = (bx + math.cos(a - 0.35) * 0.25, by + math.sin(a - 0.35) * 0.25, zz)
        RL.tube("black", (bx, by, zz), tip, 0.01, 4, r1=0.005, caps=False, soft=True)
        zz += 0.15
# the cam ring at the left end that keeps the tines down
RL.tube("chassis", (0, 0, -rh - 0.08), (0, 0, -rh - 0.03), REEL_R * 0.55, 24)
reel = RL.finish()
lib.bake_occlusion(reel, ground=False, rays=12, reach=0.5)
export("combineReel", reel)

# the unload auger about its turret pivot: tube along +x with a slight rise, flanges, the spout and its light
AU = Combo("combineAuger")
rise = 0.35
AU.tube("chassis", (0, -0.24, 0), (0, 0.08, 0), 0.27, 22)  # the turret's turning ring
AU.tube("paint", (0, 0, 0), (AUG_LEN, rise, 0), AUG_R, 24)
x = 1.0
while x < AUG_LEN - 0.3:
    y = x * rise / AUG_LEN
    AU.tube("chassis", (x, y, 0), (x + 0.06, (x + 0.06) * rise / AUG_LEN, 0), AUG_R + 0.028, 24)
    x += 1.6
el = AU.bm("chassis", soft=True)
bmesh.ops.create_uvsphere(el, u_segments=20, v_segments=12, radius=AUG_R + 0.04)
AU.tube("chassis", (AUG_LEN, rise, 0), (AUG_LEN + 0.12, -0.15, 0), AUG_R * 0.92, 18, r1=AUG_R * 1.05)
AU.tube("rubber", (AUG_LEN + 0.12, -0.15, 0), (AUG_LEN + 0.16, -0.38, 0), AUG_R * 0.98, 16, r1=AUG_R * 1.1)
AU.box("black", AUG_LEN - 0.55, AUG_LEN - 0.35, 0.5, 0.64, -0.1, 0.1)
AU.box("lamp", AUG_LEN - 0.36, AUG_LEN - 0.34, 0.52, 0.62, -0.08, 0.08)
AU.box("black", AUG_LEN - 0.2, AUG_LEN - 0.08, rise + 0.2, rise + 0.3, -0.07, 0.07)  # the spout camera
# a support strut under the inner third
AU.tube("chassis", (0.4, -0.1, 0), (2.6, rise * 2.6 / AUG_LEN - 0.18, 0), 0.04, 8)
auger = AU.finish()
lib.bake_occlusion(auger, ground=False, rays=12, reach=0.5)
export("combineAuger", auger)

# a spreader disc with six curved paddles, horizontal, about its centre
DI = Model("combineDisc")
DI.tube("self", (0, -0.015, 0), (0, 0.015, 0), DISC_R, 28)
for k in range(6):
    a0 = k / 6 * 2 * math.pi
    pts = []
    for i in range(5):
        t = i / 4
        a = a0 + t * 0.5
        pts.append((math.cos(a) * (0.08 + t * (DISC_R - 0.1)), 0.06, math.sin(a) * (0.08 + t * (DISC_R - 0.1))))
    DI.path("self", pts, 0.018, 4, soft=False)
DI.tube("self", (0, 0, 0), (0, 0.1, 0), 0.07, 12)
disc = DI.finish(bevel_width=0.004)
lib.bake_occlusion(disc, ground=False, rays=8, reach=0.3)
export("combineDisc", disc)

# the rotary screen: a perforated disc (dark), its rim, radial ribs, the hub
SC = Model("combineScreen")
SC.tube("self", (0, -0.02, 0), (0, 0.02, 0), SCREEN_R, 40)
for k in range(8):
    a = k / 8 * 2 * math.pi
    SC.box("self", -0.025, 0.025, 0.02, 0.06, 0.08, SCREEN_R - 0.02, m=Matrix.Rotation(a, 4, "Y"))
SC.tube("self", (0, 0.0, 0), (0, 0.1, 0), 0.1, 14)
screen = SC.finish(bevel_width=0.004)

lib.bake_occlusion(screen, ground=False, rays=8, reach=0.3)
export("combineScreen", screen)
