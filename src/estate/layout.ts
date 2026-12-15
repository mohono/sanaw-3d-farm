import { TOUR } from "../tour/flag";

// The estate. Its outline, its roads and its gates.
// Metres; +x right, +z toward the hero camera.
//
//   west side  the orchard and the greenhouse complex, and in front of
//              them Field B's maize pivot, turning in its field
//   east side  the grain yard and Field A's wheat, and in front of them the office at the crossroads
//              of the main road and the pivot road, and the HQ corner (the house, the solar plant)
//   in front   Field B's pivot, with the water hub on its east side and the weather station on its west
//
// One main road at x = 95 runs from the gate on the front edge to the back of the estate; a cross
// road joins the west side to it, and a ring road runs round the inside of the fence.
//
// The guided route keeps its recorded footprint. In free exploration the old
// eastern lane stays in place as the service road between wheat and livestock.
export const expansion = !TOUR;
export const farmRoadX = 340;

export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** The boundary fence (the hedge stands just inside it). */
export const estate: Rect = { x0: -279, x1: expansion ? 559 : 349, z0: -215, z1: 319 };

/** The ring road's centre line, nine metres inside the perimeter. */
export const ring: Rect = { x0: -270, x1: estate.x1 - 9, z0: -206, z1: 310 };

/** The main road's centre line (x), from the regional road through the main gate to the back of the estate. */
export const mainRoadX = 95;
/** The west end of the cross road sits farther north to clear the full maize circle. */
export const pivotRoadZ = 138;
export const orchardRoadZ = pivotRoadZ - 12;
export const orchardFront = orchardRoadZ - 8;

/** The way in: the main gate on the front edge, and the lorry gate on the farm road at the back (kept shut). */
export const mainGate = { x: mainRoadX, z: estate.z1, w: 10 };
export const lorryGate = { x: farmRoadX, z: estate.z0, w: 8 };

/** Is (x, z) inside the estate's fence, give or take `margin` metres? */
export const inEstate = (x: number, z: number, margin = 0) =>
  x > estate.x0 - margin && x < estate.x1 + margin && z > estate.z0 - margin && z < estate.z1 + margin;

export type Pt = [number, number];

/** The fence's line, a closed loop starting at the main gate (so its gateways split it cleanly). */
export const fenceLoop: Pt[] = [
  [mainGate.x, estate.z1],
  [estate.x1, estate.z1],
  [estate.x1, estate.z0],
  [estate.x0, estate.z0],
  [estate.x0, estate.z1],
  [mainGate.x, estate.z1],
];
/** The clipped boundary hedge runs this far inside the fence, round the same loop. */
export const hedgeInset = 2.6;
export const hedgeLoop: Pt[] = fenceLoop.map(([x, z]) => [
  x === estate.x0 ? x + hedgeInset : x === estate.x1 ? x - hedgeInset : x,
  z === estate.z0 ? z + hedgeInset : z - hedgeInset,
]);

/**
 * The estate's power. The utility's line comes up the access lane to the metering pole at the
 * main gate; from there the estate's own line runs up the main road's west verge and along the
 * grain yard's south side, and a tap off it runs to each place that uses power, ending at that
 * place's transformer pole. (Each tap starts on a corner pole of the main line.)
 */
const W = mainRoadX - 4.5;
export const waterPole: Pt = [-75, 211];
export const power = {
  feed: [[W, 532], [W, 314]] as Pt[],
  main: [[W, 314], [W, 258], [W, 198], [W, 151], [W, 133], [W, 78], [W, -143], [330, -143]] as Pt[],
  /** the grain yard's transformer: on the pole nearest the elevator leg */
  yardTx: [176, -143] as Pt,
  taps: {
    /** the farm office, at the crossroads (its pole at the office's north-west corner) */
    office: [[W, 151], [108, 151]],
    /** the solar plant's inverter station */
    solar: [[W, 198], [242, 198]],
    /** the water hub's pump panel, out across Field B's east strip (farm/layout's hub, pole at its north-west corner) */
    hub: [[W, 151], [waterPole[0], 151], waterPole],
    /** the shared greenhouse transformer in the front service yard */
    greenhouse: [[W, 78], [65, 78]],
    /** along the pivot road and along the west track to the orchard's well head (orchard/layout) */
    orchard: [[W, 133], [-95, 133], [-95.5, orchardFront - 6]],
  } satisfies Record<string, Pt[]>,
};

/**
 * The HQ: the farm office at the centre of the estate's roads, where the main road meets the pivot
 * road (the farm is run from here, so it sits between the greenhouse, the wheat and the pivot), and
 * the HQ corner in front of the wheat, east of the main road: the gatehouse, the owner's house.
 */
export const hq = {
  /** graded flat: the gatehouse, the house and its garden */
  pad: { x0: 100, x1: 240, z0: 222, z1: 304 },
  /** graded flat: the office and its car park */
  officePad: { x0: 100, x1: 160, z0: 145, z1: 193 },
  office: { x0: 112, x1: 140, z0: 150, z1: 164, eave: 4.2, rise: 1.4 },
  parking: { x0: 110, x1: 152, z0: 171, z1: 189 },
  gatehouse: { x0: 102, x1: 106, z0: 293.5, z1: 298.5, eave: 2.9, rise: 0.5 },
  flag: { x: 108, z: 167.5 },
  /** the owner's house in its walled garden (the opening is on the garden's west side, at z = gate) */
  garden: { x0: 160, x1: 232, z0: 236, z1: 302, gate: 290 },
  house: { x0: 172, x1: 190, z0: 250, z1: 264, eave: 3.4, rise: 1.3 },
  pool: { x0: 176, x1: 186, z0: 270, z1: 274 },
};

/** The farm's solar plant, fenced, in the east of the HQ corner; its service track comes in at z = gateZ. */
export const solar = { x0: 244, x1: 332, z0: 150, z1: 300, gateZ: 214 };

/** The avenue along the main road's east side, from the office's car park to the gatehouse (gaps for the power taps and the solar track). */
export const avenue = { x: mainRoadX + 8.5, z: [192, 204, 228, 240, 252, 264, 276, 288] };

/** Ground the estate grades flat, levelled to its mean height (as farm/layout's pads). */
export const estatePads: (Rect & { blend: number })[] = [
  { ...hq.pad, blend: 25 },
  { ...hq.officePad, blend: 12 },
  { x0: solar.x0, x1: solar.x1, z0: solar.z0, z1: solar.z1, blend: 15 },
  // the greenhouse complex
  { x0: -82, x1: 86, z0: -190, z1: 130, blend: 8 },
];
