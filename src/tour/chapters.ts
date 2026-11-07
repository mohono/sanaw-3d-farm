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

export const chapters: Chapter[] = [
  {
    id: "today",
    title: "Today",
    keys: [
      // high over the south-east corner, along the farm's east side, over the wheat, the greenhouses and the garden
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
    id: "greenhouse",
    title: "Greenhouse",
    keys: [
      // down to Greenhouse A's south face: the fan wall, the yard, the crew at work
      fly([40, 26, -30], [-10, 3, -85]),
      { d: 9, caption: "ghBefore", rest: true, p: [30, 15, -42], l: [-12, 3, -86] },
      // in over the fans to the cross aisle
      fly([3.8, 5.4, -64], [3.8, 2.6, -110], { fov: 50 }),
      fly([3.8, 4.6, -80], [-20, 3, -84], { rest: true }),
      // down the cross aisle to the west compartment's probes, hung from their truss with their Sensor Hub
      fly([-45.4, 3.2, -79.0], [-40.2, 3.9, -82.8], { rest: true }),
      { d: 12, moment: "ghMonitor", p: [-45.0, 3.2, -79.1], l: [-40.1, 3.9, -82.8] },
      // then along the aisle with their cable, down the wall to the station's panel
      { d: L("ghMonitor") - 12, moment: "ghMonitor", p: [-15, 3.1, -81.3], l: [-6.8, 1.8, -78.3] },
      // the cooling chain: the station's panel with the vents' drive and the pad pump's relay, then back and up to see the roof vents shut and the fans start
      { d: 4, moment: "ghCool", p: [-0.6, 2.7, -81.5], l: [-6.5, 2.1, -78.3] },
      { d: 9, moment: "ghCool", p: [-1.4, 2.65, -81.55], l: [-6.8, 2.0, -78.3] },
      { d: 9, moment: "ghCool", p: [-4, 7.5, -88], l: [-30, 7, -110] },
      { d: L("ghCool") - 22, moment: "ghCool", p: [-1.4, 2.65, -81.55], l: [-17, 1.5, -78.3] },
      // up through the roof and back over the yard: the west compartment, whose probe goes quiet, and the grower below
      { d: 6, moment: "ghAlert", p: [22, 38, -22], l: [-28, 0, -95], fov: 46 },
      { d: L("ghAlert") - 6, moment: "ghAlert", p: [25, 40, -18], l: [-28, 0, -95] },
    ],
  },
  {
    id: "garden",
    title: "Garden",
    keys: [
      // across to the orchard, down over the wide alley between its blocks
      fly([-150, 30, -40], [-182, 2, -120]),
      fly([-182, 11, -44], [-182, 2, -120]),
      { d: 9, caption: "orBefore", rest: true, p: [-182, 8, -56], l: [-182, 2.2, -130] },
      // to the well head across the cross road: the station's frame, the pump's starter, the booster
      fly([-116.5, 4.2, -30.0], [-103.2, 1.4, -40.0], { rest: true }),
      { d: 5, moment: "orAuto", p: [-116.1, 4.1, -30.3], l: [-103.2, 1.4, -40.0] },
      { d: 5, moment: "orAuto", p: [-115.6, 4.0, -30.7], l: [-103.2, 1.4, -40.0] },
      // then out along the buried main to the main block's valve box, as the chain opens it
      { d: 7, moment: "orAuto", p: [-131, 7.5, -93], l: [-140, 0.8, -105.2] },
      { d: L("orAuto") - 17, moment: "orAuto", p: [-132, 7.2, -94], l: [-140, 0.8, -105.2] },
      // back at the head: the drip main's flow and pressure on the filters' header, the buffer tank
      { d: 5, moment: "orMonitor", p: [-113.6, 3.4, -31.6], l: [-102.4, 1.8, -40.2] },
      { d: L("orMonitor") - 5, moment: "orMonitor", p: [-114.2, 3.5, -31.3], l: [-102.4, 1.8, -40.2] },
      // up and back: the garden and the office both in view as the internet drops
      { d: 7, moment: "orOffline", p: [-170, 80, -120], l: [20, 0, 90] },
      { d: L("orOffline") - 7, moment: "orOffline", p: [-160, 76, -112], l: [25, 0, 95] },
    ],
  },
  {
    id: "weather",
    title: "Weather & water",
    keys: [
      // down to the weather station beside the office
      fly([150, 30, 215], [188, 3, 168]),
      { d: 9, caption: "wxBefore", rest: true, p: [163, 8, 197], l: [190, 3, 165] },
      { d: 4, moment: "wxMonitor", p: [168, 11.5, 193], l: [186, 5, 165] },
      { d: L("wxMonitor") - 4, moment: "wxMonitor", p: [170, 12.5, 194.5], l: [186, 5.5, 164] },
      // over Field B to its centre: the Cellular Station's rack beside the pivot's panel, the circle around it
      fly([-62, 18, 254], [-85, 1.5, 225.5]),
      { d: L("pivot"), moment: "pivot", p: [-64, 17, 252], l: [-85, 1.5, 225.5] },
      // to the water hub from the north
      fly([40, 22, 150], [33, 2, 228]),
      { d: 9, moment: "water", p: [31, 12.5, 170], l: [33, 2, 228] },
      { d: 4, moment: "water", p: [30.5, 12.8, 168.5], l: [33, 2, 228] },
      // the pump is on: in over the berm to the well's outfall as the water arrives, then back out
      { d: 5, moment: "water", p: [39.5, 6.5, 211.5], l: [46.3, 2.6, 222] },
      { d: 5, moment: "water", p: [39, 6.3, 212.5], l: [46.3, 2.6, 222] },
      { d: L("water") - 23, moment: "water", p: [29, 13.5, 164], l: [32, 2, 228] },
    ],
  },
  {
    id: "finale",
    title: "The whole farm",
    keys: [
      fly([120, 160, 360], [40, 0, 60]),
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
