// The estate's arable land: where everything on it stands. Field A, east of the greenhouse, is
// ripe wheat under a live harvest; behind it, on the back edge, the grain yard. Field B, at the front
// of the estate's west side, is a small center pivot irrigating maize, fed from the water hub
// to its east (the well and the booster), which also feeds Field A's
// hydrants. The weather station in the HQ corner serves the whole estate.
// Metres; +x right, +z toward the hero camera (the back of the farm is −z).
//
// Imports only the (import-free) estate outline: the terrain, the field map and the shaders all read it.

import { farmRoadX, orchardRoadZ, pivotRoadZ, ring, waterPole } from "../estate/layout";

export type Pt = [number, number];
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/**
 * Field A, the wheat: a rectangle with drill rows and tramlines running along z (back to front).
 * z0 is its back edge (by the yard), z1 its front (toward the camera). Its front part was
 * harvested days ago and is being ploughed; the combine is working the back part, the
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

/**
 * The part of the front stubble going under the plough, its bales all carted away. Passes run along
 * x, working north from the front of the field. Headlands either end leave the tractors room to
 * turn, and the stubble between it and the wheat stays unploughed: the combine, the grain cart and
 * the baler turn there.
 */
export const ploughLand = {
  x0: 136,
  x1: 308,
  z1: 134,
  furrows: 4,
  furrowW: 0.4,
  /** passes of the pair of tractors (each pass turns two strips), and how many were done before the cycle opens */
  passes: 14,
  done: 6,
};
/** The strip one plough turns in a pass. */
export const ploughStrip = ploughLand.furrows * ploughLand.furrowW;
/** The land's north edge. */
export const ploughZ0 = ploughLand.z1 - ploughLand.passes * 2 * ploughStrip;

/** The grain yard on the back edge of the wheat (graded flat). */
export const yard: Rect = { x0: 104, z0: -198, x1: 330, z1: -142 };

/** The farm road beside the wheat: from the lorry gate on the country road down to the front of the estate. */
export const farmRoad: Pt[] = [
  [farmRoadX, -249],
  [farmRoadX, -150],
  [farmRoadX, ring.z1],
];

/** Field B bounds. Only the west side extends north toward the orchard. */
export const fieldB: Rect = { x0: -262, z0: orchardRoadZ + 8, x1: 86, z1: ring.z1 - 8 };
export const waterSideZ0 = pivotRoadZ + 8;

/** The center pivot sits midway between the west cross road and the ring road. */
export const pivot = {
  x: fieldB.x0 + (fieldB.x1 - fieldB.x0) / 4,
  z: (fieldB.z0 + fieldB.z1) / 2,
  spans: [35, 35],
  overhang: 5,
  gunReach: 6,
  /** Seconds for one turn. A real pivot takes a day or more; here it goes round where you can watch it. */
  revSeconds: 240,
};
/** Radius of each drive tower (and so of each wheel-rut ring). */
export const towerRadii = pivot.spans.map((_, i) => pivot.spans.slice(0, i + 1).reduce((a, b) => a + b, 0));
/** Watered radius: the last span plus its overhang. */
export const pivotRadius = towerRadii[towerRadii.length - 1] + pivot.overhang;
/** Maize grows out to here; beyond it the corners stay dry. */
export const maizeRadius = pivotRadius + pivot.gunReach;

/** Anchor the pump station's local coordinates to the supply pole on its west side. */
export const hubShift = { x: waterPole[0] - 351, z: waterPole[1] - 107 };
const hub = <T extends { x: number; z: number }>(p: T): T => ({ ...p, x: p.x + hubShift.x, z: p.z + hubShift.z });
const hubRect = <T extends Rect>(r: T): T => ({ ...r, x0: r.x0 + hubShift.x, x1: r.x1 + hubShift.x, z0: r.z0 + hubShift.z, z1: r.z1 + hubShift.z });
export const pumpPad: Rect = hubRect({ x0: 348, z0: 103, x1: 373, z1: 137 });
/** The fish pond's area is measured at the waterline, inside the sloped liner. */
const bank = { crest: 2.6, water: 2.05, floor: -0.8, slope: 3.2 };
const inset = bank.slope * (bank.crest - bank.water) / (bank.crest - bank.floor);
const width = 122, length = 15000 / width;
const west = pumpPad.x1 + 5 + inset;
export const pondCentre = { x: west + width / 2, z: (waterSideZ0 + fieldB.z1) / 2 };
export const pond: Rect = {
  x0: west, x1: west + width, z0: pondCentre.z - length / 2, z1: pondCentre.z + length / 2,
};
export const reservoir = {
  ...bank, x0: pond.x0 - inset, x1: pond.x1 + inset, z0: pond.z0 - inset, z1: pond.z1 + inset,
};
export const dock = { x: reservoir.x0, z: pondCentre.z - 36, length: 12 };
export const feedYard: Rect = { x0: pumpPad.x0, x1: reservoir.x0 - 6, z0: dock.z - 19, z1: dock.z + 7 };
// The four wakes circulate clockwise around the pond.
export const aerators = [
  { x: pondCentre.x - 31, z: pondCentre.z - 32, yaw: 0 },
  { x: pondCentre.x + 31, z: pondCentre.z - 32, yaw: -Math.PI / 2 },
  { x: pondCentre.x + 31, z: pondCentre.z + 32, yaw: Math.PI },
  { x: pondCentre.x - 31, z: pondCentre.z + 32, yaw: Math.PI / 2 },
];
export const reservoirPad: Rect = {
  x0: reservoir.x0 - 6, x1: reservoir.x1 + 6, z0: reservoir.z0 - 6, z1: reservoir.z1 + 6,
};
/** The well (vertical-turbine pump) and the booster station that feeds the pivot and the hydrants directly from the well. */
export const well = hub({ x: 360, z: 118 });
export const booster = hub({ x: 366, z: 108 });
/** Field A's hydrants: fixed-sprinkler risers along its west edge, fed by a buried lateral from the booster. */
export const hydrants = { x: 108, z: [-118, -82, -46, -10, 26, 62, 98, 128] };

/**
 * Harvest support, parked where it stays out of every machine's way (each point is the vehicle's
 * centre, h its heading in the ground plane): the manager's pickup and the field service truck on
 * the margin between the main road and Field A, nose to tail; and the fire-standby water tanker
 * (a tractor and tank trailer, the point its rear axle) on the stubble along the field's east
 * edge, clear of the combine's run home and the ploughs' headland.
 */
export const support = {
  pickup: { x: 99.8, z: -108.6, h: -Math.PI / 2 },
  bowser: { x: 99.8, z: -117.4, h: -Math.PI / 2 },
  tanker: { x: 322, z: 68, h: -Math.PI / 2 },
};

/**
 * The weather station's plot, beside the farm office at the crossroads, on open mown grass east of its
 * car park: a full meteorological garden, big enough to read from across the farm.
 */
export const weatherPlot = { x: 188, z: 168, size: 22 };
/** Its 10 m wind mast, in the plot's north-west quarter. */
export const weatherMast = { x: weatherPlot.x - 5, z: weatherPlot.z - 5 };
/** The traditional instruments' places in the plot, and its gate (in the middle of the west side, toward the office). */
export const weatherKit = {
  gate: { x: weatherPlot.x - weatherPlot.size / 2, z: weatherPlot.z, w: 1.8 },
  screen: { x: weatherPlot.x + 5, z: weatherPlot.z - 5 },
  pan: { x: weatherPlot.x + 5, z: weatherPlot.z + 4.5 },
  gauge: { x: weatherPlot.x + 1.5, z: weatherPlot.z + 7 },
  soil: { x: weatherPlot.x - 5, z: weatherPlot.z + 5 },
  /** the windsock on its pole in the north-east corner, seen from right across the farm */
  sock: { x: weatherPlot.x + 9, z: weatherPlot.z - 9, h: 6.5 },
  /** the observer's hut, outside the gate */
  hut: { x: weatherPlot.x - weatherPlot.size / 2 - 3.5, z: weatherPlot.z + 5 },
};
/** The plot's gravel paths: in from the gate to the middle, and out to each instrument. */
export const weatherPaths: Pt[][] = [weatherMast, weatherKit.screen, weatherKit.pan, weatherKit.gauge, weatherKit.soil].map((q) => [
  [weatherKit.gate.x, weatherKit.gate.z],
  [weatherPlot.x, weatherPlot.z],
  [q.x, q.z],
]);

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
  { ...reservoirPad, x0: pumpPad.x0, blend: 25 },
  { x0: weatherPlot.x - weatherPlot.size / 2 - 3, z0: weatherPlot.z - weatherPlot.size / 2 - 3, x1: weatherPlot.x + weatherPlot.size / 2 + 3, z1: weatherPlot.z + weatherPlot.size / 2 + 3, blend: 15 },
];

/** Is (x, z) inside the rectangle? */
export const inRect = (x: number, z: number, r: Rect) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
/** Inside the watered circle, excluding the central equipment pad. */
export function onMaize(x: number, z: number) {
  const d = Math.hypot(x - pivot.x, z - pivot.z);
  return d < maizeRadius && d > 5;
}

/**
 * The grain yard's plant. North of the truck lane: four bins in a row with the elevator leg
 * between them, the tower dryer, and the overhead load-out bin straddling the lane; then the
 * workshop and the open-fronted machinery shed at the east end. South of the lane: the scale
 * house by the weighbridge, the fuel station and the header trailer.
 */
export const yardPlan = {
  bins: [150, 165, 187, 202].map((x) => ({ x, z: -184 })),
  binR: 5.5,
  binEave: 11.4,
  leg: { x: 176, z: -173, h: 31 },
  dryer: { x: 222, z: -181 },
  loadout: { x: 214, z: yardLane.z },
  scaleHouse: { x: 136, z: -151 },
  fuel: { x: 247, z: -150 },
  workshop: { x0: 232, x1: 252, z0: -196, z1: -179 },
  shed: { x0: 262, x1: 322, z0: -196, z1: -174 },
  headerTrailer: { x: 292, z: -150 },
  /** the collector drag conveyor along the bins' south side, which the bins unload into (its centre line) */
  collectorZ: -175.6,
  /** the dust cyclone that aspirates the receiving pit, beside the pit shed */
  cyclone: { x: yardLane.pitX + 12, z: yardLane.z + 8 },
  /** the farm office at the yard's west end, and the staff parking beside it */
  office: { x0: 108, x1: 121, z0: -195, z1: -187 },
  parking: { x0: 123, x1: 135, z0: -196, z1: -186 },
  /** this harvest's straw, carted in and stacked: round bales in a pyramid stack, its long axis along x */
  baleStack: { x0: 300, x1: 314, z: -149 },
  /** the tall yard lights: where each pole stands, and which way (±z) its floods aim */
  lights: [[118, -147, -1], [196, -147, -1], [258, -166, -1], [324, -150, -1]] as [number, number, number][],
};
