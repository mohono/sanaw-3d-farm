// The commercial greenhouse: where everything in its lot stands. Metres; +x right, +z toward
// the hero camera. A steel gothic multi-span of 16 × 9.6 m spans and 16 × 4 m bays, about one
// hectare, split by a partition on the main track's line into two climate compartments:
// tomato (west) and cucumber (east). Air runs from the pad wall on the back gable to the fans on
// the front gable, downwind, 64 m. Heights are above the house's floor level, house.y.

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

/** The partition between the compartments (a gutter line, in line with the main track). */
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

/** The central yard in front of the house, up to the lot's gate on the main track. */
export const yard = { x0: -18, x1: 25, z0: house.z1, z1: -30 };

/** Grey blockouts for the buildings to come: each replaced by the real thing in its own slice. */
export const blocks = {
  packing: { x0: -74, x1: -18, z0: -58, z1: -36, h: 6 },
  fertigation: { x0: 46, x1: 64, z0: -60, z1: -46, h: 4.5 },
  tanks: [
    { x: 30, z: -41, r: 4.5, h: 5 },
    { x: 40.5, z: -41, r: 4.5, h: 5 },
  ],
  well: { x0: 50, x1: 54, z0: -40, z1: -36, h: 1.6 },
  boiler: { x0: 56, x1: 72, z0: -170, z1: -158, h: 6 },
  chimney: { x: 66, z: -155, r: 0.45, h: 18 },
  buffer: { x: 77, z: -164, r: 1.6, h: 7 },
  co2: { x: 80, z: -155, r: 1, h: 5 },
  sump: { x0: -8, x1: 12, z0: -149, z1: -144.5, h: 1.6 },
};
