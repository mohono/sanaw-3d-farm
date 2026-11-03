// The guided tour's route. Metres; +x right, +z toward the opening view, the back of the farm is −z.
// A chapter is a flight in and a slow move at its subject; `d` is the seconds from the key before.
// Keys with `on` are relative to something that moves, so the camera can travel with it.
// A key with a `moment` is a slow hold while that platform recording plays in the dock.

import { momentLength, type MomentId } from "../story/moments";

type V3 = [number, number, number];

export type Key = {
  /** seconds since the previous key */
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
};

export type Chapter = { id: string; title: string; keys: Key[] };

export const chapters: Chapter[] = [
  {
    id: "arrival",
    title: "Arrival",
    keys: [
      { d: 0, p: [440, 150, 300], l: [215, 0, 40], fov: 46 },
      { d: 7, p: [352, 62, 150], l: [190, 0, 10] },
      { d: 8, on: "combine", p: [38, 20, -46], l: [-6, 1, 8], fov: 42 },
      { d: 9, on: "combine", p: [30, 15, -40], l: [-6, 1.5, 6] },
    ],
  },
  {
    id: "weather",
    title: "Field weather",
    keys: [
      { d: 7, p: [90, 4, -18], l: [104, 1.6, -30], fov: 40 },
      { d: 8, p: [93.5, 2.6, -23], l: [104, 1.6, -30], fov: 34 },
    ],
  },
  {
    id: "grain",
    title: "Grain store",
    keys: [
      { d: 4, p: [100, 26, -80], l: [160, 4, -150], fov: 46 },
      { d: 5, p: [138, 16, -118], l: [178, 5, -172] },
      { d: 9, p: [152, 13, -122], l: [180, 5, -172] },
    ],
  },
  {
    id: "greenhouse",
    title: "Greenhouse",
    keys: [
      { d: 5, p: [92, 24, -66], l: [30, 4, -105] },
      { d: 5, p: [40, 11, -58], l: [10, 3, -100] },
      // in through the clear film above the fans and the closed roller doors, down into the cross aisle
      { d: 5, p: [3.8, 5.2, -64], l: [3.8, 2.6, -110], fov: 50 },
      { d: 3, p: [3.8, 4.8, -77], l: [3.8, 2.4, -120] },
      { d: 3, p: [3.8, 3.1, -80.6], l: [3.8, 2.2, -135] },
      { d: 4, p: [2.8, 2.9, -80.2], l: [3.8, 2.2, -135] },
    ],
  },
  {
    id: "orchard",
    title: "Orchard",
    keys: [
      { d: 6, p: [-40, 35, -70], l: [-140, 2, -90], fov: 46 },
      // over the wide alley between the blocks, just above the hedgerows
      { d: 5, p: [-182, 11, -44], l: [-182, 2, -120] },
      { d: 9, p: [-182, 7, -56], l: [-182, 2.2, -130] },
    ],
  },
  {
    id: "pivot",
    title: "Pivot irrigation",
    keys: [
      { d: 5, p: [-140, 36, 110], l: [-88, 0, 224] },
      { d: 5, p: [-52, 13, 148], l: [-85, 2, 215] },
      { d: 9, p: [-38, 10, 158], l: [-82, 2, 215] },
    ],
  },
  {
    id: "water",
    title: "Water",
    keys: [
      { d: 5, p: [70, 24, 128], l: [130, 2, 165] },
      { d: 4, p: [112, 12, 130], l: [132, 2, 165] },
      { d: 8, p: [122, 9, 136], l: [132, 2, 165] },
      // the well pump switched on from the platform: a pull-back to the whole chain (the hub's station
      // on its pole, the pump, the booster, the reservoir and the HQ behind, where the gateway is),
      // settled before the first command, then a slow drift while the recording plays
      { d: 9, moment: "water", p: [121, 12.5, 110], l: [123, 2, 168] },
      { d: 4, moment: "water", p: [120.5, 12.8, 108.5], l: [123, 2, 168] },
      // the pump is on: in over the berm to the well's outfall as the water arrives, then back out
      { d: 5, moment: "water", p: [129.5, 6.5, 151.5], l: [136.3, 2.6, 162] },
      { d: 5, moment: "water", p: [129, 6.3, 152.5], l: [136.3, 2.6, 162] },
      { d: momentLength("water") - 23, moment: "water", p: [119, 13.5, 104], l: [122, 2, 168] },
    ],
  },
  {
    id: "office",
    title: "Farm office",
    keys: [
      { d: 5, p: [120, 8, 290], l: [160, 3, 250] },
      { d: 8, p: [128, 7, 296], l: [160, 3, 250] },
      { d: 7, p: [150, 70, 370], l: [90, 0, 200] },
      { d: 7, p: [140, 150, 430], l: [55, 0, 130] },
    ],
  },
];

export type TimedKey = Key & { t: number; fov: number };

/** Every key on one timeline. */
export const timeline: TimedKey[] = [];
/** When each chapter's flight begins. */
export const chapterStart: number[] = [];
/** When each platform moment's recording starts and ends on the tour. */
export type MomentSpan = { id: MomentId; chapter: number; t0: number; t1: number };
export const momentSpans: MomentSpan[] = [];
{
  let t = 0, fov = 46;
  for (const [ci, c] of chapters.entries()) {
    chapterStart.push(t);
    for (const k of c.keys) {
      // a moment may run over several keys in a row
      const last = momentSpans[momentSpans.length - 1];
      if (k.moment && last?.id === k.moment && last.t1 === t) last.t1 += k.d;
      else if (k.moment) momentSpans.push({ id: k.moment, chapter: ci, t0: t, t1: t + k.d });
      t += k.d;
      fov = k.fov ?? fov;
      timeline.push({ ...k, t, fov });
    }
  }
}
export const DURATION = timeline[timeline.length - 1].t;
