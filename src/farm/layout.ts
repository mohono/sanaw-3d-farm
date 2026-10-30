// The industrial arable farm, east of the greenhouse: where everything on it stands.
// Field A is ripe wheat under a live harvest; behind it, on the back edge, the grain yard;
// beyond the farm road, Field B is a center pivot irrigating maize, fed by the well and pump
// station in its south-west corner. The weather station on the meadow serves the whole site.
// Metres; +x right, +z toward the hero camera (the back of the farm is −z).
//
// Kept free of other imports: the terrain, the field map and the shaders all read it.

export type Pt = [number, number];
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/**
 * Field A, the wheat: a rectangle with drill rows and tramlines running along z (back to front).
 * z0 is its back edge (by the yard), z1 its front (toward the camera). Its front part was
 * harvested days ago (stubble and round bales); the combine is working the back part, the
 * "live block", in passes along z that move east from the track: the first of them run right
 * through the hero shot. The live block's headlands were opened first and are already cut.
 */
export const fieldA = {
  x0: 105,
  x1: 328,
  z0: -134,
  z1: 138,
  /** the live block's front edge: everything in front of it was harvested earlier */
  liveZ1: 40,
  /** headland already cut along the west and east sides, and across the back (turning room) */
  sideHeadland: 12,
  backHeadland: 28,
  passes: 16,
};
/** The live block's passes: west edge of the first pass, its end lines, and the working width of one pass (≈12.4 m, a 12 m header with a little overlap). */
export const passX0 = fieldA.x0 + fieldA.sideHeadland;
export const passZ0 = fieldA.z0 + fieldA.backHeadland;
export const passZ1 = fieldA.liveZ1;
export const passWidth = (fieldA.x1 - fieldA.x0 - fieldA.sideHeadland * 2) / fieldA.passes;

/** The grain yard on the back edge of the wheat (graded flat). */
export const yard: Rect = { x0: 104, z0: -198, x1: 330, z1: -142 };

/** The farm road between the fields: from the country road down to the pump station. */
export const farmRoad: Pt[] = [
  [340, -249],
  [340, -150],
  [340, 122],
];

/** Field B: the square the pivot sits in. */
export const fieldB: Rect = { x0: 352, z0: -178, x1: 712, z1: 138 };

/** The center pivot: three 49 m spans and a 9 m overhang; the end gun throws about 22 m further in the corners. */
export const pivot = {
  x: 532,
  z: -20,
  spans: [49, 49, 49],
  overhang: 9,
  gunReach: 22,
};
/** Radius of each drive tower (and so of each wheel-rut ring). */
export const towerRadii = pivot.spans.map((_, i) => pivot.spans.slice(0, i + 1).reduce((a, b) => a + b, 0));
/** Watered radius: the last span plus its overhang. */
export const pivotRadius = towerRadii[towerRadii.length - 1] + pivot.overhang;
/** Maize grows out to here; beyond it the corners stay dry. */
export const maizeRadius = pivotRadius + pivot.gunReach;

/** The well and pump station, in Field B's south-west corner by the farm road. */
export const pumpPad: Rect = { x0: 348, z0: 104, x1: 384, z1: 134 };

/** The weather station's fenced plot on the meadow between the greenhouse and the wheat. */
export const weatherPlot = { x: 60, z: 48, size: 10 };

/**
 * Where the grain truck is loaded: in Field A's back headland, heading west for the yard (the
 * point is its fifth wheel). It takes two loads at the near spot, in the hero shot, while the
 * combine works the western passes, then waits further east as the work moves away.
 */
export const truckSpots = [
  { x: 124, z: -128.6 },
  { x: 217, z: -128.6 },
];
/** The truck's lane through the grain yard, west to east, with the weighbridge and the receiving pit on it (their centres). */
export const yardLane = { z: -160, scaleX: 136, pitX: 176 };

/** Ground graded flat: each pad is levelled to its mean height, blending back into the land over `blend` metres. */
export const pads: (Rect & { blend: number })[] = [
  { ...yard, x0: yard.x0 - 4, x1: yard.x1 + 4, z0: yard.z0 - 4, blend: 30 },
  { ...pumpPad, blend: 25 },
  { x0: weatherPlot.x - 9, z0: weatherPlot.z - 9, x1: weatherPlot.x + 9, z1: weatherPlot.z + 9, blend: 20 },
];

/** Is (x, z) inside the rectangle? */
export const inRect = (x: number, z: number, r: Rect) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
/** Is (x, z) on Field B's maize (inside the square and the watered circle, off the pivot pad)? */
export function onMaize(x: number, z: number) {
  const d = Math.hypot(x - pivot.x, z - pivot.z);
  return inRect(x, z, fieldB) && d < maizeRadius && d > 5;
}
