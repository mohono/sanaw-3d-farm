// The commercial greenhouse: where everything in its lot stands. Metres; +x right, +z toward
// the hero camera. Each block is a steel gothic multi-span of 16 × 9.6 m spans and 16 × 4 m bays,
// about one hectare, split by a partition on the gate's line into two climate compartments:
// tomato (west) and cucumber (east). Air runs from the pad wall on one gable to the fans on the
// other, 64 m, about as far as evaporative cooling carries. Everything below describes the first
// greenhouse, behind the cross road; the second is its mirror image in front of it (see `blocks`).
// Heights are above the house's floor level, house.y.

export const house = {
  x0: -74.6,
  x1: 79,
  z0: -142,
  z1: -78,
  spans: 16,
  span: 9.6,
  bays: 16,
  bay: 4,
  gutter: 6.5,
  ridge: 9.5,
  /** floor level: the lot is graded flat to within a few centimetres */
  y: 0.03,
  /** the knee wall round the house */
  knee: 1,
};

/** The partition between the compartments (a gutter line, in line with the gate). */
export const partitionX = house.x0 + 8 * house.span;

/** The cross aisle along the fan wall, concrete; the rows stop at its back edge. */
export const aisle = { z0: house.z1 - 4, z1: house.z1 };

/** Height of the arch at t, 0 at the gutter to 1 at the ridge: steep at the gutter, still pitched at the ridge (a pointed, gothic arch). */
export function archY(t: number) {
  return house.gutter + (house.ridge - house.gutter) * (0.55 * t + 0.45 * Math.sin((t * Math.PI) / 2));
}

/** Left edge of span s. */
export const spanX = (s: number) => house.x0 + s * house.span;

/** Roof height over x, anywhere in the house. */
export function roofY(x: number) {
  const f = (x - house.x0) / house.span;
  const u = f - Math.floor(f);
  return archY(1 - Math.abs(u * 2 - 1));
}

/** The front wall's openings: three slots per span, two fans' slots next to the partition are the roller doors. */
export const fanSize = 1.38;
export const fanY = 2.1;
export const doorHeight = 3.2;
export function fanWallSlots() {
  const fans: number[] = [], doors: number[] = [];
  for (let s = 0; s < house.spans; s++)
    for (let k = 0; k < 3; k++) {
      const x = spanX(s) + (house.span * (k + 0.5)) / 3;
      if ((s === 7 && k === 2) || (s === 8 && k === 0)) doors.push(x);
      else fans.push(x);
    }
  return { fans, doors };
}

/** The pad wall's opening in the back gable, above its knee. */
export const pad = { y0: 0.5, y1: 2.9 };

/** The central yard in front of the house, up to the lot's gate on the cross road. */
export const yard = { x0: -18, x1: 25, z0: house.z1, z1: -30 };

/** The crop rows: six in each span, at 1.6 m, on hanging gutters between the pad wall and the cross aisle. */
export const rowSpacing = house.span / 6;
export const rowZ = { z0: house.z0 + 2.4, z1: aisle.z0 - 0.5 };
export const rows = (() => {
  const out: { x: number; comp: 0 | 1; span: number; zone: number }[] = [];
  for (let s = 0; s < house.spans; s++)
    for (let k = 0; k < 6; k++) {
      const comp = s < 8 ? 0 : 1;
      out.push({ x: spanX(s) + (k + 0.5) * rowSpacing, comp, span: s, zone: Math.floor(s / 2) });
    }
  return out;
})();
export const gutterY = 0.85;
export const wireY = 4.2;
/** The x range a valve zone waters (eight zones, four per compartment, two spans each). */
export const zoneRange = (zone: number): [number, number] => [spanX(zone * 2), spanX(zone * 2 + 2)];

/** The film's opening for each roof vent: the east slope, from the ridge down to this point of the arch. */
export const ventT = 0.5;

/** The lean water and service yard, front-east, around the transformer pole at (65, −40). */
export const water = {
  well: { x: 52, z: -38 },
  raw: { x: 40.5, z: -41, r: 4.5, h: 5, level: 4.1 },
  treated: { x: 30, z: -41, r: 4.5, h: 5 },
};
export const room = { x0: 46, x1: 64, z0: -60, zRoom: -51, z1: -45, eave: 3.9 };
/** The pipe bridge from the fertigation room to the house. */
export const bridgeX = 52.6;

/** The packing hall, front-west: its dock opens on the central yard. */
export const hall = { x0: -74, x1: -18, z0: -58, z1: -36, eave: 5.4, rise: 1.5, dockZ: -47 };

/** The pad-water sump behind the back gable, and the boiler yard, back-east. */
export const sump = { x0: -8, x1: 12, z0: -149, z1: -144.5, h: 1.4 };
export const boiler = { x0: 56, x1: 72, z0: -170, z1: -158, eave: 5.2, chimney: { x: 66, z: -155, r: 0.42, h: 18 }, buffer: { x: 77, z: -164, r: 1.6, h: 7 }, co2: { x: 80, z: -155, r: 1, h: 5 } };

/** The security fence just inside the lot's edge, with its gate on the cross road. */
export const fenceLine = { x0: -80.5, x1: 84.5, z0: -188, z1: -31.5, gate: 2, gateWidth: 11 };

// ── the second greenhouse: block A's whole zone, mirrored across the cross road ──

/** Its lot, fenced like the first, with its gate on the same line, on the cross road. */
export const frontLot = { x0: -82, x1: 86, z0: -14, z1: 130 };
export const frontFence = { x0: -80.5, x1: 84.5, z0: -12.5, z1: 128.5, gate: fenceLine.gate, gateWidth: fenceLine.gateWidth };

/**
 * One greenhouse, as a copy of the first: `flip` turns it end for end, so the two stand face to
 * face, each one's fans and service yard on the cross road between them. z' = dz + z, or dz − z flipped.
 */
export type Block = { name: string; flip: boolean; dz: number; houses: [number, number] };
export const blocks: Block[] = [
  { name: "A", flip: false, dz: 0, houses: [1, 2] },
  { name: "B", flip: true, dz: -44, houses: [3, 4] },
];
/** A z in block A's coordinates, in the given block. */
export const blockZ = (b: Block, z: number) => (b.flip ? b.dz - z : b.dz + z);

/** Beyond this distance a block's fine steel and fans are under a pixel, and are left out. */
export const FINE_DETAIL = 380;
/** Beyond this the crop rows are too fine to draw cleanly, and each compartment is one smooth surface. */
export const CROP_DETAIL = 260;
