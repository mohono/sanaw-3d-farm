// The commercial apple orchard: where everything in its lot stands. Metres; +x right, +z toward
// the hero camera. Trellised M9 hedgerows run along z (across x they would hide the alleys from the
// hero, and along z the low sun runs almost straight down them), at x = multiples of 3.5 m.
// A wide alley splits the netted west block from the open east blocks, and a cross alley at
// z −112…−104 carries the main pipe. The service yard fills the front-east corner, the part of the
// lot nearest the camera that stays in the hero frame (the front-left corner falls outside it).

export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type Block = "net" | "main" | "golab" | "front";

export const ROW_GAP = 3.5;
export const IN_ROW = 1.25;
export const TREE_H = 3;

/** The lot, as in land/layout.ts. */
export const lot: Rect = { x0: -262, x1: -98, z0: -192, z1: -30 };

/** The tree lines run between the two headlands, broken by the cross alley. */
export const headland = { back: -186, front: -38 };
export const crossAlley = { z0: -112, z1: -104 };

/** The first and last row indices, x = k × ROW_GAP. Row −52 is left out: the wide alley between the blocks. */
const K0 = -73, K1 = -29, SPINE = -52, GOLAB_END = -44;

export const yard: Rect = { x0: -149, x1: -98, z0: -76, z1: -30 };

/** The wide alley in place of a row. */
export const spine = { x0: SPINE * ROW_GAP - 2, x1: SPINE * ROW_GAP + 2 };

export type RowRun = { x: number; z0: number; z1: number; block: Block };

/** Every continuous stretch of trees. */
export const runs: RowRun[] = (() => {
  const out: RowRun[] = [];
  for (let k = K0; k <= K1; k++) {
    if (k === SPINE) continue;
    const x = k * ROW_GAP;
    const net = k < SPINE;
    out.push({ x, z0: headland.back, z1: crossAlley.z0, block: net ? "net" : "main" });
    if (net) out.push({ x, z0: crossAlley.z1, z1: headland.front, block: "net" });
    else if (k <= GOLAB_END) out.push({ x, z0: crossAlley.z1, z1: headland.front, block: "golab" });
    else out.push({ x, z0: crossAlley.z1, z1: yard.z0 - 4, block: "front" });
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
  { x0: -151.5, x1: lot.x1, z0: yard.z0 - 4, z1: lot.z1 },
];
