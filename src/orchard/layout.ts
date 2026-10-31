// The commercial apple orchard: where everything in its lot stands. Metres; +x right, +z toward
// the hero camera. Trellised M9 hedgerows run along z (across x they would hide the alleys from the
// hero, and along z the low sun runs almost straight down them), at x = multiples of 3.5 m.
// A wide alley splits the netted west block from the open east blocks, and a cross alley at
// z −112…−104 carries the main pipe. Everything that isn't a tree stands in one row along the cross
// road, across the whole width of the lot, on the same front line as the greenhouse's packing hall.
// Across the cross road the rows carry on, on the same grid, in the south orchard, as big again: two
// sections either side of a cross alley.

export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type Block = "net" | "main" | "golab" | "front" | "s1" | "s2" | "s3";

export const ROW_GAP = 3.5;
export const IN_ROW = 1.25;
export const TREE_H = 3;

/** The lot behind the cross road, as in land/layout.ts: the first orchard, with the yard and the machines. */
export const lot: Rect = { x0: -262, x1: -98, z0: -192, z1: -30 };
/** The south orchard, in front of the cross road. */
export const lotSouth: Rect = { x0: lot.x0, x1: lot.x1, z0: -14, z1: 130 };
/** The whole of it (for what shows when the camera is near any of it). */
export const lotAll: Rect = { x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: lotSouth.z1 };
/** The south orchard's sections, between its headlands and a cross alley. */
export const southSections: { z0: number; z1: number; west: Block; east: Block }[] = [
  { z0: -8, z1: 58, west: "s1", east: "s2" },
  { z0: 66, z1: 124, west: "s3", east: "s1" },
];

/** The tree lines run between the two headlands, broken by the cross alley. */
export const headland = { back: -186, front: -60.5 };
export const crossAlley = { z0: -112, z1: -104 };

/** The first and last row indices, x = k × ROW_GAP. Row −52 is left out: the wide alley between the blocks. */
const K0 = -73, K1 = -29, SPINE = -52, GOLAB_END = -44;

/** The yard: a gravel band across the whole lot, between the trees and the cross road. */
export const yard: Rect = { x0: lot.x0, x1: lot.x1, z0: headland.front + 1.5, z1: lot.z1 };

/** The wide alley in place of a row. */
export const spine = { x0: SPINE * ROW_GAP - 2, x1: SPINE * ROW_GAP + 2 };

/** k: the row's index, x = k × ROW_GAP; zone: which valve waters it. */
export type RowRun = { k: number; x: number; z0: number; z1: number; block: Block; zone: number };

/** Every continuous stretch of trees. */
export const runs: RowRun[] = (() => {
  const out: RowRun[] = [];
  for (let k = K0; k <= K1; k++) {
    if (k === SPINE) continue;
    const x = k * ROW_GAP;
    const net = k < SPINE;
    out.push({ k, x, z0: headland.back, z1: crossAlley.z0, block: net ? "net" : "main", zone: net ? 0 : 2 });
    if (net) out.push({ k, x, z0: crossAlley.z1, z1: headland.front, block: "net", zone: 1 });
    else if (k <= GOLAB_END) out.push({ k, x, z0: crossAlley.z1, z1: headland.front, block: "golab", zone: 3 });
    else out.push({ k, x, z0: crossAlley.z1, z1: headland.front, block: "front", zone: 3 });
    // and on across the cross road
    southSections.forEach((sec, i) => out.push({ k, x, z0: sec.z0, z1: sec.z1, block: net ? sec.west : sec.east, zone: (net ? 0 : 2) + (i % 2) }));
  }
  return out;
})();

/** The ground that isn't under rows, painted as plain mown grass or yard in land/fieldMap.ts. */
export const grassStrips: Rect[] = [
  { x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: headland.back },
  { x0: lot.x0, x1: lot.x1, z0: headland.front, z1: lot.z1 },
  { x0: lot.x0, x1: lot.x1, z0: crossAlley.z0, z1: crossAlley.z1 },
  { x0: spine.x0, x1: spine.x1, z0: lot.z0, z1: lot.z1 },
  { x0: lot.x0, x1: K0 * ROW_GAP - 2, z0: lot.z0, z1: lot.z1 },
  { x0: K1 * ROW_GAP + 1.75, x1: lot.x1, z0: lot.z0, z1: lot.z1 },
  // the south orchard's headlands, alleys and margins
  { x0: lot.x0, x1: lot.x1, z0: lotSouth.z0, z1: southSections[0].z0 },
  { x0: lot.x0, x1: lot.x1, z0: southSections[1].z1, z1: lotSouth.z1 },
  { x0: lot.x0, x1: lot.x1, z0: southSections[0].z1, z1: southSections[1].z0 },
  { x0: spine.x0, x1: spine.x1, z0: lotSouth.z0, z1: lotSouth.z1 },
  { x0: lot.x0, x1: K0 * ROW_GAP - 2, z0: lotSouth.z0, z1: lotSouth.z1 },
  { x0: K1 * ROW_GAP + 1.75, x1: lot.x1, z0: lotSouth.z0, z1: lotSouth.z1 },
];

/** Where the alley beside row k runs (between rows k and k + 1). */
export const alleyX = (k: number) => (k + 0.5) * ROW_GAP;

/** The Golab rows already picked, the current ones still carrying fruit. */
export const PICKED_TO = -49;

/** The anti-hail net over the west block: ridges over every second row, valleys between. */
export const net = { x0: -259, x1: -183, z0: -188, z1: headland.front + 2, ridge: 4.9, valley: 4.1, firstRidge: -255.5, step: 7 };

/** A frost fan where the alleys cross, standing by in July, and one on the south orchard's wide alley. */
export const frostFan = { x: -182, z: -108, h: 10.6, r: 2.9 };
export const frostFanSouth = { ...frostFan, z: 62 };

// ── the yard ────────────────────────────────────────────────────────────────────────────────
// The row, west to east, on one front line (z −36, as the packing hall), from one side of the lot to
// the other: the machinery shed; the cold room, whose door faces the end of the grading line; the
// grading line; the empty bins; the chemical store and the sprayer's mix pad; the well, tank and filters.
export const shed = { x0: -259, x1: -231, z0: -46, z1: -36, eave: 4.5, rise: 1.2 };
export const coldRoom = { x0: -217, x1: -201, z0: -48, z1: -36, eave: 5, doorZ: -42, doorW: 3.4, doorH: 3.6 };
export const grading = { x0: -194.5, x1: -178.5, z0: -49, z1: -36, eave: 4.6, rise: 0.9 };
export const binStack = { x0: -165, x1: -152, z0: -48, z1: -36 };
export const chemStore = { x0: -139.4, x1: -134, z0: -43, z1: -36, eave: 3 };
export const mixPad = { x0: -131, x1: -118, z0: -46, z1: -36 };
/** Well, tank, filters and fertigation. */
export const head = { x0: -115, x1: -98.4, z0: -52, z1: -36, well: { x: -111.5, z: -48.5 }, tank: { x: -102.2, z: -47.5, r: 3.1, h: 3.8 } };
/** Valve boxes, one per zone, on the main along the cross alley. */
export const valves = [
  { x: -222, z: -104.9, zone: 0 },
  { x: -216, z: -104.9, zone: 1 },
  { x: -140, z: -104.9, zone: 2 },
  { x: -146, z: -104.9, zone: 3 },
  // the south orchard's, on the sub-main along its first alley
  { x: -222, z: southSections[1].z0 - 0.9, zone: 0 },
  { x: -216, z: southSections[1].z0 - 0.9, zone: 1 },
  { x: -140, z: southSections[1].z0 - 0.9, zone: 2 },
  { x: -146, z: southSections[1].z0 - 0.9, zone: 3 },
];
/** Bin size: within the range sold for apples (100–120 × 120 × 74 cm). */
export const BIN = { w: 1.2, d: 1.2, h: 0.74 };
