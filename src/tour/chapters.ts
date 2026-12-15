// The guided tour's route: from the farm as it is run today to the same farm run on the SANAW
// platform. Metres; +x right, +z toward the opening view, the back of the farm is −z.
//
//   today      a slow glide over the whole farm, nothing digital in sight: the old way, in words
//   digital    up over the office at the crossroads: the gateway finds every station on the estate,
//              and from then on the network stays on
//   greenhouse the old way first, then the platform monitors it, runs its fans, and raises the alarm
//   garden     the old way first, then the ET drip chain, its readings, and the night drip with no internet
//   weather    the weather station by the office, the pivot through its Cellular Station, the well pump
//   finale     the whole farm, as the platform's map draws it
//
// Places without devices (the wheat, the grain yard, the solar plant, the house) are only flown over.
// A key's `d` is the seconds from the key before; `fly()` works it out from the distance, at a speed
// that suits the height, so the camera never rushes. Keys with a `moment` are holds while that
// platform recording plays in the dock; keys with a `caption` show the old way in words.

import { aerators, booster, dock, pivot, pondCentre, reservoir, well } from "../farm/layout";
import { blockZ, blocks, type Block } from "../greenhouse/layout";
import { coldRoom, head } from "../orchard/layout";
import type { CaptionId } from "../story/captions";
import { momentLength, type MomentId } from "../story/moments";

type V3 = [number, number, number];

export type Key = {
  /** seconds since the previous key (NaN: worked out from the distance flown, see `fly`) */
  d: number;
  /** camera position */
  p: V3;
  /** where it looks */
  l: V3;
  /** vertical field of view; the previous key's when left out */
  fov?: number;
  /** p and l are offsets from this moving thing */
  on?: "combine";
  /** the platform moment that plays during this move; the `d`s of a moment's keys add up to the recording's length */
  moment?: MomentId;
  /** the words shown during this move */
  caption?: CaptionId;
  /** the camera comes to rest at this key (moments rest at both their ends anyway) */
  rest?: boolean;
};

export type Chapter = { id: string; title: string; keys: Key[] };

/** A flight to here from the key before, its time worked out from the distance (see `timeAlong`). */
const fly = (p: V3, l: V3, more: Partial<Key> = {}): Key => ({ d: NaN, p, l, ...more });
/** A moment's hold: the first part of its recording `d` seconds, the rest given by `rest`. */
const L = momentLength;

/** Close-ups follow the same local coordinates as each wing's equipment. */
function wingKeys(wing: Block, keys: Key[]) {
  const position = ([x, y, z]: V3): V3 => [x, y, blockZ(wing, z)];
  return keys.map((k) => ({ ...k, p: position(k.p), l: position(k.l) }));
}

const { x: px, z: pz } = pondCentre;
const { x: ax, z: az } = aerators[0];
const { x: dx, z: dz } = dock;
const tip = dx + dock.length;
const overview: V3 = [px, 2, pz];

export const chapters: Chapter[] = [
  {
    id: "today",
    title: "Today",
    keys: [
      // high over the south-east corner, along the farm's east side, over the wheat, the greenhouse and the garden
      { d: 0, p: [430, 175, 520], l: [130, 0, 150], fov: 46 },
      fly([300, 125, 250], [180, 0, -40], { caption: "today1" }),
      fly([175, 110, -70], [40, 0, -140], { caption: "today1" }),
      fly([20, 125, -120], [-150, 0, -80], { caption: "today2" }),
      fly([-120, 150, 60], [-60, 0, 180], { caption: "today2" }),
    ],
  },
  {
    id: "digital",
    title: "Going digital",
    keys: [
      // down to the office at the crossroads, to the network cabinet on its gable: the on-site server, the
      // switch, the SANAW Gateway and the 4G modem, its antenna on the apex
      fly([96, 9, 160], [112, 2, 152.5]),
      fly([108.2, 2.1, 154.0], [112, 1.75, 152.15], { fov: 50, rest: true }),
      { d: 5.5, moment: "switchon", p: [108.6, 2.05, 153.8], l: [112, 1.75, 152.15] },
      // then up and away as the gateway finds the stations and their cables draw out across the estate
      { d: L("switchon") - 5.5, moment: "switchon", p: [45, 290, 322], l: [40, 0, 48], fov: 46 },
    ],
  },
  {
    id: "weather",
    title: "Weather",
    keys: [
      // next door to the office: the weather station, the old way, then its probes and the day's ET₀
      fly([150, 30, 215], [188, 3, 168]),
      { d: 6, caption: "wxBefore", rest: true, p: [163, 8, 197], l: [190, 3, 165] },
      { d: 4, moment: "wxMonitor", p: [168, 11.5, 193], l: [186, 5, 165] },
      { d: L("wxMonitor") - 4, moment: "wxMonitor", p: [170, 12.5, 194.5], l: [186, 5.5, 164] },
      fly([184.6, 2.7, 168.4], [183, 2.3, 163.3], { rest: true }),
      { d: 12, moment: "wxEt", p: [184.4, 2.7, 168.2], l: [183, 2.4, 163.3], fov: 50 },
      { d: L("wxEt") - 12, moment: "wxEt", p: [186.5, 6.5, 170.5], l: [183, 6.5, 163] },
    ],
  },
  {
    id: "greenhouse",
    title: "Greenhouse",
    keys: wingKeys(blocks[0], [
      // down to the greenhouse’s south face: the fan wall, the yard, the crew at work
      fly([40, 26, -30], [-10, 3, -85]),
      { d: 6, caption: "ghBefore", rest: true, p: [30, 15, -42], l: [-12, 3, -86] },
      // the yard's mast: the air and the light outside; then in, along a row to the pad end, and to the fan end's measuring point
      fly([17.2, 3.3, -66.2], [21.2, 2.3, -71.6], { fov: 50, rest: true }),
      { d: 6, moment: "ghMonitor", p: [17.0, 3.3, -66.6], l: [21.2, 2.4, -71.6] },
      { d: 7, moment: "ghMonitor", p: [-43.6, 3.4, -98], l: [-41, 3.1, -124] },
      { d: L("ghMonitor") - 13, moment: "ghMonitor", p: [-45.2, 3.2, -79.2], l: [-40.6, 3.6, -82.8] },
      // along the cross aisle to the partition: the roof-and-climate station's panel
      fly([-1.3, 2.3, -84.2], [2.1, 1.8, -86.8], { rest: true }),
      { d: 4, moment: "ghCool", p: [-1.2, 2.3, -84.3], l: [2.1, 1.8, -86.8] },
      { d: 9, moment: "ghCool", p: [-1.0, 2.25, -84.6], l: [2.1, 1.75, -86.9] },
      // the roof vents shutting overhead, then the fan wall's relays starting the fans
      { d: 10, moment: "ghCool", p: [-14, 4.8, -86], l: [-30, 8.8, -114] },
      { d: L("ghCool") - 23, moment: "ghCool", p: [-1.4, 2.65, -81.55], l: [-17, 1.5, -78.3] },
      // under the screen as the light goes: it pulls back
      fly([-20, 2.8, -94], [-28, 6.2, -122], { rest: true }),
      { d: L("ghScreen"), moment: "ghScreen", p: [-20.5, 2.75, -95], l: [-29, 6.3, -123] },
      // up through the roof: the west compartment from above, where a probe goes quiet
      { d: 6, moment: "ghAlert", p: [22, 38, -22], l: [-28, 0, -95], fov: 46 },
      { d: L("ghAlert") - 6, moment: "ghAlert", p: [25, 40, -18], l: [-28, 0, -95] },
      // over the loading apron to the boiler yard: the CO2 tank and its dosing valves
      fly([82, 20, -34], [78, 2, -5]),
      fly([74.2, 3.3, 2.8], [78.8, 1.9, -4.4], { fov: 50, rest: true }),
      { d: L("ghCo2"), moment: "ghCo2", p: [73.8, 3.2, 2.4], l: [78.6, 1.8, -4.6] },
      // the boiler station on the boiler house's wall, armed for the night
      fly([59.8, 2.4, -4.4], [59.3, 1.8, -8], { rest: true }),
      { d: L("ghHeat"), moment: "ghHeat", p: [59.6, 2.35, -4.6], l: [59.3, 1.75, -8] },
      // across the yard to the fertigation room: the station, the zone valves' relays, the filters
      fly([71, 16, -35], [52, 2, -56]),
      fly([53.2, 2.6, -52.6], [48.6, 1.8, -59.6], { rest: true }),
      { d: 16, moment: "ghFert", p: [53.0, 2.6, -53.0], l: [48.4, 1.8, -59.6] },
      { d: L("ghFert") - 16, moment: "ghFert", p: [55.4, 2.4, -54.2], l: [58.4, 1.2, -58.8] },
      { d: L("ghFilter"), moment: "ghFilter", p: [55.8, 2.1, -55.6], l: [57.4, 1.0, -58.8] },
      // out to the well head and the raw tank
      fly([57, 6.8, -30], [46, 1.5, -40], { rest: true }),
      { d: L("ghRefill"), moment: "ghRefill", p: [56.6, 6.6, -30.4], l: [46, 1.6, -40] },
    ]),
  },
  {
    id: "nursery",
    title: "Nursery",
    keys: wingKeys(blocks[1], [
      // over the continuous roof to the nursery: the benches of seedlings
      fly([55, 96, -205], [0, 3, -178]),
      fly([24, 22, -58], [-12, 2, -84]),
      fly([-44.6, 2.3, -84.2], [-40.6, 1.3, -93], { fov: 50, rest: true }),
      { d: 6, moment: "nurseryMonitor", p: [-44.4, 2.25, -84.4], l: [-40.6, 1.3, -93] },
      { d: L("nurseryMonitor") - 6, moment: "nurseryMonitor", p: [-44.2, 2.1, -100], l: [-41, 1.3, -112] },
      // along the benches as the mist comes on
      { d: 8, moment: "nurseryMist", p: [-31, 2.7, -89], l: [-39, 1.6, -118] },
      { d: L("nurseryMist") - 8, moment: "nurseryMist", p: [-30.5, 2.6, -91], l: [-40, 1.5, -122] },
      // back to the fan wall: the doors and their contacts' hub on the station's panel
      fly([-1.8, 2.6, -83.4], [-4.5, 2.2, -78.4], { rest: true }),
      { d: L("nurseryDoor"), moment: "nurseryDoor", p: [-1.6, 2.6, -83.6], l: [-4.5, 2.2, -78.4] },
    ]),
  },
  {
    id: "garden",
    title: "Garden",
    keys: [
      // across to the orchard, down over the wide alley between its blocks
      fly([-96, 142, 175], [-182, 0, -30]),
      fly([-182, 11, -44], [-182, 2, -120]),
      { d: 6, caption: "orBefore", rest: true, p: [-182, 8, -56], l: [-182, 2.2, -130] },
      // the night drip: the main block's soil station first, the well head's pump and booster, the block's valve box
      fly([-138.3, 1.9, -152.6], [-138.7, 0.8, -146.4], { rest: true }),
      { d: 7, moment: "orEt", p: [-138.3, 1.9, -152.4], l: [-138.7, 0.8, -146.4] },
      { d: 4.5, moment: "orEt", p: [-107, 60, -8], l: [-123, 1, 60] },
      { d: 4.5, moment: "orEt", p: [-116.1, 4.1, head.z1 + 5.7], l: [-103.2, 1.4, head.pump.z + 0.4] },
      { d: 5, moment: "orEt", p: [-116, 52, 18], l: [-147, 0, -49] },
      { d: 5, moment: "orEt", p: [-131, 7.5, -93], l: [-140, 0.8, -105.2] },
      { d: L("orEt") - 26, moment: "orEt", p: [-132, 7.2, -94], l: [-140, 0.8, -105.2] },
      // back at the head: the drip main's probes, the filters' two-headed one; then the net's canopy probe
      fly([-114, 55, 22], [-115, 0, 94]),
      fly([-113.6, 3.4, head.z1 + 4.4], [-102.4, 1.8, head.pump.z + 0.2], { rest: true }),
      { d: 8, moment: "orMonitor", p: [-113.8, 3.4, head.z1 + 4.6], l: [-102.4, 1.8, head.pump.z + 0.2] },
      { d: 7, moment: "orMonitor", p: [-102.8, 2.7, head.z1 + 0.4], l: [-105.8, 1.2, head.filter.z + 0.6] },
      { d: 5, moment: "orMonitor", p: [-167, 72, -4], l: [-212, 0, -78] },
      { d: L("orMonitor") - 20, moment: "orMonitor", p: [-229.0, 2.4, -157.6], l: [-232.4, 1.6, -152.4] },
      // the frost fan where the alleys cross, armed and waiting
      fly([-176.2, 3.4, -101.2], [-181, 3.6, -107.6], { rest: true }),
      { d: L("orFrost"), moment: "orFrost", p: [-176.0, 3.4, -101.6], l: [-181, 3.8, -107.6] },
      // the cold room in the yard, its door and its compressor's relay
      fly([-182, 50, 36], [-204, 2, 110]),
      fly([-196.4, 2.4, coldRoom.doorZ - 0.2], [-201, 1.8, coldRoom.doorZ - 2.6], { rest: true }),
      { d: L("orCold"), moment: "orCold", p: [-196.2, 2.4, coldRoom.doorZ - 0.6], l: [-201, 1.8, coldRoom.doorZ - 2.6] },
      // up and back: the garden and the office both in view as the internet drops
      { d: 7, moment: "orOffline", p: [-170, 80, -120], l: [20, 0, 90], fov: 46 },
      { d: L("orOffline") - 7, moment: "orOffline", p: [-160, 76, -112], l: [25, 0, 95] },
      fly([px - 54, 138, pz + 141], overview, { fov: 51, rest: true }),
    ],
  },
  {
    id: "aquaculture",
    title: "Aquaculture",
    keys: [
      { d: 6, p: [px - 30, 106, pz + 118], l: overview, rest: true },
      { d: 3.6, p: [ax + 8, 6, az + 6], l: [ax + 1, 2.5, az], rest: true },
      { d: 2.4, p: [ax + 5, 5, az + 6], l: [ax + 1, 2.5, az], rest: true },
      { d: 2.5, p: [tip + 9.4, 12.4, dz + 10.2], l: [tip + 4, 2.3, dz + 1], rest: true },
      { d: 4.5, p: [tip + 5.4, 11.3, dz + 8], l: [tip + 4.3, 2.25, dz + 1.1], rest: true },
      { d: 3.5, p: [dx + 5.5, 4.5, dz + 1.65], l: [dx + 5.2, 4.3, dz - 1], rest: true },
      { d: 3.5, p: [dx + 5.1, 4.38, dz + 1.3], l: [dx + 5.2, 4.3, dz - 1], rest: true },
      { d: 4, p: [well.x + 5, 19, well.z - 23], l: [well.x + 5, 2, well.z - 4], rest: true },
    ],
  },
  {
    id: "fields",
    title: "Water & fields",
    keys: [
      // to the water hub from the north: the pump switched from the dashboard
      fly([well.x + 3, 14, 174], [booster.x, 2, 228]),
      { d: 9, moment: "water", p: [well.x + 4, 12.5, 170], l: [booster.x, 2, 228], fov: 50 },
      { d: 4, moment: "water", p: [well.x + 3.5, 12.8, 168.5], l: [booster.x, 2, 228] },
      { d: 5, moment: "water", p: [well.x + 12.5, 6.5, 211.5], l: [reservoir.x0 + 1.3, 2.6, well.z] },
      { d: 5, moment: "water", p: [well.x + 12, 6.3, 212.5], l: [reservoir.x0 + 1.3, 2.6, well.z] },
      { d: L("water") - 23, moment: "water", p: [well.x + 2, 13.5, 164], l: [booster.x - 1, 2, 228] },
      // the booster's drive and the main's Pressure Probe
      fly([booster.x + 7.6, 2.8, booster.z - 5.4], [booster.x + 3.4, 1.8, booster.z], { rest: true }),
      { d: L("hubBooster"), moment: "hubBooster", p: [booster.x + 7.4, 2.8, booster.z - 5.2], l: [booster.x + 3.4, 1.8, booster.z] },
      // over Field B: the soil post out in the circle, then the Cellular Station's rack at the pivot's centre
      fly([pivot.x + 40, 72, pivot.z + 63], [pivot.x, 0, pivot.z]),
      fly([pivot.x - 19.6, 3.4, pivot.z + 23.8], [pivot.x - 24.5, 0.8, pivot.z + 18.4], { rest: true }),
      { d: 7, moment: "pivotSoil", p: [pivot.x - 19.8, 3.4, pivot.z + 23.6], l: [pivot.x - 24.5, 0.8, pivot.z + 18.4] },
      { d: L("pivotSoil") - 7, moment: "pivotSoil", p: [pivot.x + 8.2, 3.0, pivot.z + 6.2], l: [pivot.x + 3, 1.4, pivot.z + 1.2] },
    ],
  },
  {
    id: "grain",
    title: "Grain store",
    keys: [
      // over Field A and its harvest to the grain yard: the bins, their probes on the roofs, the fans' relays
      fly([150, 40, 20], [175, 0, -120]),
      fly([160, 7, -158], [176, 6, -182], { fov: 50, rest: true }),
      { d: 12, moment: "grainAir", p: [160.5, 7, -158.5], l: [176, 6, -182] },
      { d: L("grainAir") - 12, moment: "grainAir", p: [151.2, 2.7, -171.2], l: [151, 1.6, -176.4] },
    ],
  },
  {
    id: "office",
    title: "The platform",
    keys: [
      // back to the office at the crossroads: its cabinet, where the on-site server runs every chain
      fly([104, 4, 158], [112, 2, 152]),
      { d: 12, moment: "reports", p: [104.4, 3.6, 157.6], l: [112, 2, 152], fov: 50 },
      { d: L("reports") - 12, moment: "reports", p: [102.5, 6.5, 162], l: [114, 2, 150] },
      // and the whole farm, as the platform's map draws it
      fly([120, 160, 360], [40, 0, 60], { fov: 46 }),
      { d: 8, moment: "finale", p: [200, 280, 480], l: [40, 0, 60] },
      { d: L("finale") - 8, moment: "finale", p: [180, 300, 470], l: [40, 0, 60] },
    ],
  },
];

/** A flight's time: its length at a cruising speed that grows with height (about 18 m/s near the ground, 70 m/s high up), never longer than 8 s. */
function timeAlong(a: V3, b: V3) {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const speed = 15 + ((a[1] + b[1]) / 2) * 0.24;
  return Math.min(Math.max(dist / speed, 2), 8);
}

export type TimedKey = Key & { t: number; fov: number };

/** Every key on one timeline. */
export const timeline: TimedKey[] = [];
/** When each chapter's flight begins. */
export const chapterStart: number[] = [];
/** When each platform moment's recording starts and ends on the tour. */
export type MomentSpan = { id: MomentId; chapter: number; t0: number; t1: number };
export const momentSpans: MomentSpan[] = [];
/** When each caption is shown. */
export type CaptionSpan = { id: CaptionId; t0: number; t1: number };
export const captionSpans: CaptionSpan[] = [];
{
  let t = 0, fov = 46;
  let prev: V3 | null = null;
  for (const [ci, c] of chapters.entries()) {
    chapterStart.push(t);
    for (const key of c.keys) {
      const k: Key = { ...key, d: Number.isNaN(key.d) ? (prev ? timeAlong(prev, key.p) : 0) : key.d };
      // a moment or a caption may run over several keys in a row
      const lastM = momentSpans[momentSpans.length - 1];
      if (k.moment && lastM?.id === k.moment && lastM.t1 === t) lastM.t1 += k.d;
      else if (k.moment) momentSpans.push({ id: k.moment, chapter: ci, t0: t, t1: t + k.d });
      const lastC = captionSpans[captionSpans.length - 1];
      if (k.caption && lastC?.id === k.caption && lastC.t1 === t) lastC.t1 += k.d;
      else if (k.caption) captionSpans.push({ id: k.caption, t0: t, t1: t + k.d });
      t += k.d;
      fov = k.fov ?? fov;
      timeline.push({ ...k, t, fov });
      prev = k.p;
    }
  }
}
export const DURATION = timeline[timeline.length - 1].t;
