// The commercial apple orchard: where everything in its lot stands. Metres; +x right, +z toward
// the hero camera. Trellised M9 hedgerows run along z (across x they would hide the alleys from the
// hero, and along z the low sun runs almost straight down them), at x = multiples of 3.5 m.
// Two tractor lanes cross the rows. The middle rows run continuously through the
// change of variety and irrigation zone. All service buildings face the front road.

import { orchardFront } from "../estate/layout";

export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type Block = "net" | "main" | "golab" | "front" | "s1" | "s2" | "s3";

export const ROW_GAP = 3.5;
export const IN_ROW = 1.25;
export const TREE_H = 3;

export const lot: Rect = { x0: -262, x1: -98, z0: -192, z1: orchardFront };
export const yard: Rect = { ...lot, z0: lot.z1 - 29 };
/** The buildings face south, leaving a driveway along their front. */
export const buildingLine = yard.z1 - 6;
export const headland = { back: lot.z0 + 6, front: yard.z0 - 1.5 };
export const crossAlley = { z0: -112, z1: -104 };
export const frontAlley = { z0: 26, z1: 34 };
/** Both halves of the long middle rows meet on this tree spacing. */
export const joinZ = crossAlley.z1 + 50 * IN_ROW;

/** The first and last row indices, x = k × ROW_GAP. Row −52 is left out: the wide alley between the blocks. */
const K0 = -73, K1 = -29, SPINE = -52, GOLAB_END = -44;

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
    const east = k <= GOLAB_END ? "golab" : "front";
    out.push({ k, x, z0: crossAlley.z1, z1: joinZ, block: net ? "net" : east, zone: net ? 1 : 3 });
    out.push({ k, x, z0: joinZ, z1: frontAlley.z0, block: net ? "s1" : "s2", zone: net ? 0 : 2 });
    out.push({ k, x, z0: frontAlley.z1, z1: headland.front, block: net ? "s3" : k <= GOLAB_END ? "golab" : "s1", zone: net ? 1 : 3 });
  }
  return out;
})();

/** The ground that isn't under rows, painted as plain mown grass or yard in land/fieldMap.ts. */
export const grassStrips: Rect[] = [
  { x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: headland.back },
  { x0: lot.x0, x1: lot.x1, z0: headland.front, z1: yard.z0 },
  { x0: lot.x0, x1: lot.x1, z0: crossAlley.z0, z1: crossAlley.z1 },
  { x0: spine.x0, x1: spine.x1, z0: lot.z0, z1: lot.z1 },
  { x0: lot.x0, x1: K0 * ROW_GAP - 2, z0: lot.z0, z1: lot.z1 },
  { x0: K1 * ROW_GAP + 1.75, x1: lot.x1, z0: lot.z0, z1: lot.z1 },
  { x0: lot.x0, x1: lot.x1, ...frontAlley },
];

/** Where the alley beside row k runs (between rows k and k + 1). */
export const alleyX = (k: number) => (k + 0.5) * ROW_GAP;

/** The Golab rows already picked, the current ones still carrying fruit. */
export const PICKED_TO = -49;

/** The anti-hail net over the west block: ridges over every second row, valleys between. */
export const net = { x0: -259, x1: -183, z0: -188, z1: joinZ, ridge: 4.9, valley: 4.1, firstRidge: -255.5, step: 7 };

/** A frost fan where the alleys cross, standing by in July, and one on the south block's wide alley. */
export const frostFan = { x: -182, z: -108, h: 10.6, r: 2.9 };
export const frostFanSouth = { ...frostFan, z: (frontAlley.z0 + frontAlley.z1) / 2 };

// ── the yard ────────────────────────────────────────────────────────────────────────────────
const frontage = (x0: number, x1: number, depth: number) => ({ x0, x1, z0: buildingLine - depth, z1: buildingLine });
export const shed = { ...frontage(-259, -231, 10), eave: 4.5, rise: 1.2 };
export const coldRoom = { ...frontage(-217, -201, 12), eave: 5, doorZ: buildingLine - 6, doorW: 3.4, doorH: 3.6 };
export const grading = { ...frontage(-194.5, -178.5, 13), eave: 4.6, rise: 0.9 };
export const binStack = frontage(-165, -152, 12);
export const chemStore = { ...frontage(-139.4, -134, 7), eave: 3 };
export const mixPad = frontage(-131, -118, 10);
/** Well, tank, filters and fertigation. */
export const head = {
  ...frontage(-115, -98.4, 16),
  well: { x: -111.5, z: buildingLine - 12.5 },
  tank: { x: -102.2, z: buildingLine - 11.5, r: 3.1, h: 3.8 },
  filter: { x: -106.5, z: buildingLine - 4.4 },
  pump: { x: -101.5, z: buildingLine - 4.4 },
  skid: { x: -112.5, z: buildingLine - 4.2 },
};
export const mains = { x: lot.x1 - 1.5, north: crossAlley.z1 - 0.7, south: frontAlley.z1 - 0.7 };
/** Four valves on each branch of the shared main. */
export const valves = [mains.north, mains.south].flatMap((z) =>
  [-222, -216, -140, -146].map((x, zone) => ({ x, z: z - 0.2, zone })),
);
/** Bin size: within the range sold for apples (100–120 × 120 × 74 cm). */
export const BIN = { w: 1.2, d: 1.2, h: 0.74 };
