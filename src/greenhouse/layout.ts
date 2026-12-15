// Local coordinates for a 64 m growing section. The production wing has one section,
// the nursery two. Both face the central intake and share the front service yard.
// Dimensions in metres, heights relative to house.y.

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

/** The partition between the compartments (the central gutter line). */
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

/** The only loading apron is at the production end. */
export const yard = { x0: -18, x1: 25, z0: house.z1, z1: -22 };

/** The crop rows: six in each span, at 1.6 m, on hanging gutters between the pad wall and the cross aisle. */
export const rowSpacing = house.span / 6;
export const rowZ = { z0: house.z0 + 2.4, z1: aisle.z0 - 0.5 };
export const benchZ = { z0: rowZ.z0 + 0.6, z1: rowZ.z1 - 0.8 };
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

/** Water supply for the entire greenhouse. */
export const water = {
  well: { x: 52, z: -38 },
  raw: { x: 40.5, z: -41, r: 4.5, h: 5, level: 4.1 },
  treated: { x: 30, z: -41, r: 4.5, h: 5 },
};
export const room = { x0: 46, x1: 64, z0: -60, zRoom: -51, z1: -45, eave: 3.9 };
/** The pipe bridge from the fertigation room to the house. */
export const bridgeX = 52.6;
export const fogHeight = house.y + 5.2;
export const mistHeight = house.y + 2.3;

/** The packing hall, front-west: its dock opens on the central yard. */
export const hall = { x0: -74, x1: -18, z0: -58, z1: -36, eave: 5.4, rise: 1.5, dockZ: -47 };

/** Pad-water sump in the intake aisle. */
export const sump = { x0: -8, x1: 12, z0: -149, z1: -144.5, h: 1.4 };
/** The boiler stands beyond the loading apron, clear of the central air intake. */
export const boiler = { x0: 56, x1: 72, z0: -20, z1: -8, eave: 5.2, chimney: { x: 66, z: -5, r: 0.42, h: 18 }, buffer: { x: 77, z: -14, r: 1.6, h: 7 }, co2: { x: 80, z: -5, r: 1, h: 5 } };

export const greenhouseLot = { x0: -82, x1: 86, z0: -190, z1: 130 };

/** A single multi-span shell. Both pad walls face the intake aisle, with exhaust at the outer ends. */
const centreZ = -32;
const halfIntake = 2 * house.bay;
export const intake = { z0: centreZ - halfIntake, z1: centreZ + halfIntake };
export const sectionLength = house.z1 - house.z0;
export type Block = { name: string; flip: boolean; dz: number; houses: [number, number]; padZ: number };
export const blocks: Block[] = [
  { name: "A", flip: false, dz: intake.z1 - house.z0, padZ: house.z0, houses: [1, 2] },
  { name: "B", flip: true, dz: intake.z0 + house.z0 - sectionLength, padZ: house.z0 - sectionLength, houses: [3, 4] },
];
/** Local offsets of the bench, screen and vent sections, starting at the fans. */
export function sectionOffsets(b: Block) {
  return Array.from({ length: (house.z1 - b.padZ) / sectionLength }, (_, i) => -i * sectionLength);
}
/** A local z in a wing, converted to estate coordinates. */
export const blockZ = (b: Block, z: number) => (b.flip ? b.dz - z : b.dz + z);
export const shell = {
  x0: house.x0, x1: house.x1,
  z0: blockZ(blocks[1], house.z1), z1: blockZ(blocks[0], house.z1),
};

export const fenceLine = {
  x0: greenhouseLot.x0 + 1.5, x1: greenhouseLot.x1 - 1.5,
  z0: greenhouseLot.z0 + 2, z1: greenhouseLot.z1 - 1.5,
  gateZ: blockZ(blocks[0], yard.z1 - 6), gateWidth: 11,
};

/** Beyond this distance a block's fine steel and fans are under a pixel, and are left out. */
export const FINE_DETAIL = 380;
/** Beyond this the crop rows are too fine to draw cleanly, and each compartment is one smooth surface. */
export const CROP_DETAIL = 260;
