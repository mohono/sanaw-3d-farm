// The estate: the one property the four zones belong to. Its outline, its roads and its gates.
// Metres; +x right, +z toward the hero camera.
//
//   back row   the orchard, the greenhouse, the grain yard and Field A's wheat
//   front row  Field B's maize pivot (in front of the orchard and the greenhouse) and the
//              HQ corner (the water hub, the office and the house, in front of the wheat)
//
// One main road at x = 95 runs from the gate on the front edge to the back of the estate; the
// cross road joins the back row's zones to it, and a ring road runs round the inside of the fence.
//
// Kept free of other imports: the layout, the terrain and the field map all read it.

export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** The boundary fence (the hedge stands just inside it). */
export const estate: Rect = { x0: -279, x1: 349, z0: -215, z1: 319 };

/** The ring road's centre line, inside the fence. Its east side is the farm road. */
export const ring: Rect = { x0: -270, x1: 340, z0: -206, z1: 310 };

/** The main road's centre line (x), from the regional road through the main gate to the back of the estate. */
export const mainRoadX = 95;
/** The cross road's centre line (z), along the front of the orchard and the greenhouse. */
export const crossRoadZ = -22;

/** The way in: the main gate on the front edge, and the lorry gate on the farm road at the back (kept shut). */
export const mainGate = { x: mainRoadX, z: estate.z1, w: 10 };
export const lorryGate = { x: ring.x1, z: estate.z0, w: 8 };

/** Is (x, z) inside the estate's fence, give or take `margin` metres? */
export const inEstate = (x: number, z: number, margin = 0) =>
  x > estate.x0 - margin && x < estate.x1 + margin && z > estate.z0 - margin && z < estate.z1 + margin;
