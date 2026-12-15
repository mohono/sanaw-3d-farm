// The wider world, so every direction from the farm has its own character (no two views alike):
//   centre  the estate, its production areas in one fenced block (see src/estate/layout.ts)
//   north   the country road, pylons, wind farm, farmstead and village
//   east    a river in a shallow valley, lined with poplars, bridged by both roads
//   south   neighbouring fields behind the camera, then the regional road
//   south-east  a lake among trees
//   south-west  a woodland of pine and broadleaf
//   west    a railway with a grain elevator on its siding, and a freight train now and then
// Hedgerows and lone field trees break up the patchwork in every direction (see Trees.tsx).

import type { Pt } from "./layout";
import { expansion, grazing } from "../animal/layout";

/** The river's centre line, north to south. */
export const river = {
  pts: [
    [1400, -2500],
    [1330, -1700],
    [1260, -1100],
    [1120, -620],
    [900, -262],
    [820, 60],
    [880, 420],
    [790, 820],
    [690, 1300],
    [760, 1900],
    [700, 2500],
  ] as Pt[],
  /** flat river bed half-width; the banks then rise to the land over `bank` metres */
  bed: 16,
  bank: 70,
  /** half-width of the water surface mesh (its edges tuck under the banks) */
  waterHalf: 40,
};
/** River-bed height (it falls gently from north to south); the water stands 1 m above it. */
export const riverFloor = (z: number) => -7 - (z + 2500) * 0.0004;
export const riverWater = (z: number) => riverFloor(z) + 1;

/** A lake in the fields to the south-east: an ellipse (centre, radii, heading). */
export const lake = { x: 560, z: 820, rx: 125, rz: 78, rot: 0.3 };
/** Normalised distance from the lake centre (1 = the nominal shore). */
export function lakeDist(x: number, z: number) {
  const c = Math.cos(lake.rot), s = Math.sin(lake.rot);
  const dx = x - lake.x, dz = z - lake.z;
  const u = (dx * c - dz * s) / lake.rx, v = (dx * s + dz * c) / lake.rz;
  return Math.hypot(u, v);
}

/** The regional road behind the camera, running east–west; the estate's main road joins it at the access lane. */
export const road2: Pt[] = [
  [-2500, 620],
  [-1600, 585],
  [-1000, 560],
  [-400, 540],
  [0, 530],
  [500, 540],
  [1100, 575],
  [1700, 610],
  [2500, 650],
];

/** The railway to the west, running north–south. */
export const railway: Pt[] = [
  [-1180, -2500],
  [-1120, -1400],
  [-1060, -600],
  [-1040, 0],
  [-1060, 600],
  [-1130, 1400],
  [-1210, 2500],
];
/** The grain elevator beside the railway, and its loading siding. */
export const elevator = { x: -1000, z: 420 };
export const siding: Pt[] = [
  [-1050, 250],
  [-1043, 300],
  [-1042, 360],
  [-1046, 480],
  [-1053, 560],
  [-1058, 610],
];

/** The woodland to the south-west. */
export const woodland: Pt[] = [
  [-450, 820],
  [-650, 760],
  [-900, 800],
  [-985, 950],
  [-930, 1200],
  [-700, 1310],
  [-480, 1215],
  [-395, 1000],
];

/** Fence posts sit two metres outside the grazing line. */
export const pasture: Pt[] = expansion ? [
  [grazing.x0 + 2,grazing.z0 + 2], [grazing.x1 - 2,grazing.z0 + 2],
  [grazing.x1 - 2,grazing.z1 - 2], [grazing.x0 + 2,grazing.z1 - 2],
] : [
  [-235, 342],
  [-12, 342],
  [-12, 470],
  [-235, 470],
];

/** The wind farm to the north-east: where each turbine stands (x, z), how fast it turns (rad/s) and its rotor's starting angle. */
export const turbines: { x: number; z: number; speed: number; phase: number }[] = [
  { x: 300, z: -1250, speed: 1.42, phase: 0.3 },
  { x: 560, z: -1120, speed: 1.31, phase: 1.9 },
  { x: 820, z: -1300, speed: 1.5, phase: 0.9 },
  { x: 1080, z: -1180, speed: 1.37, phase: 2.6 },
];
