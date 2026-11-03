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
      // high over the south-east corner: the gateway searches the field and every station answers
      { d: 0, p: [470, 210, 440], l: [40, 0, 40], fov: 46 },
      { d: 3, moment: "arrival", p: [455, 222, 450], l: [40, 0, 45] },
      { d: momentLength("arrival") - 3, moment: "arrival", p: [425, 212, 432], l: [45, 0, 50] },
      // then down to the harvest
      { d: 8, p: [352, 62, 150], l: [190, 0, 10] },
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
      // the station's rack: readings rise from its Climate Probe while the dashboard updates
      { d: momentLength("weather"), moment: "weather", p: [91.5, 3.4, -20], l: [104, 1.8, -30], fov: 38 },
    ],
  },
  {
    id: "grain",
    title: "Grain store",
    keys: [
      { d: 4, p: [100, 26, -80], l: [160, 4, -150], fov: 46 },
      { d: 5, p: [138, 16, -118], l: [178, 5, -172] },
      // close on the first bin's post, where the store's air probe is about to go quiet
      { d: 8, p: [141, 7.5, -150], l: [150, 2.5, -177] },
      { d: momentLength("grain"), moment: "grain", p: [139, 7.2, -147], l: [152, 2.5, -177] },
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
      // turn west along the fan wall: its stage relays just beyond the film, the climate probe down the aisle;
      // the stages start as the air warms
      { d: 4, moment: "greenhouse", p: [2.5, 3.1, -80.6], l: [-30, 2.0, -77.6] },
      { d: momentLength("greenhouse") - 4, moment: "greenhouse", p: [1.5, 3.1, -80.7], l: [-31, 2.0, -77.8] },
    ],
  },
  {
    id: "orchard",
    title: "Orchard",
    keys: [
      { d: 6, p: [-40, 35, -70], l: [-140, 2, -90], fov: 46 },
      // over the wide alley between the blocks, just above the hedgerows
      { d: 5, p: [-182, 11, -44], l: [-182, 2, -120] },
      { d: 6, p: [-182, 7, -56], l: [-182, 2.2, -130] },
      // across the cross road to the well head: the night drip chain runs its block
      { d: 6, moment: "orchard", p: [-123, 6, -24], l: [-105, 1.6, -41] },
      { d: momentLength("orchard") - 6, moment: "orchard", p: [-121, 5.6, -25.5], l: [-105, 1.6, -41] },
    ],
  },
  {
    id: "pivot",
    title: "Pivot irrigation",
    keys: [
      { d: 5, p: [-140, 36, 110], l: [-88, 0, 224] },
      { d: 5, p: [-52, 13, 148], l: [-85, 2, 215] },
      // up and round to the field's south-east corner: the Cellular Station's rack in front, the whole
      // circle beyond with the stopped pivot, wherever its arm stands
      { d: 8, p: [42, 46, 362], l: [-75, 0, 228] },
      { d: momentLength("pivot"), moment: "pivot", p: [36, 44, 356], l: [-76, 0, 228] },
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
      // to the office's west gable, inside the avenue, where the gateway hangs by the meter box: the internet drops
      { d: 6, p: [104.5, 3.4, 270], l: [112, 2.6, 264.4], fov: 42 },
      { d: momentLength("office"), moment: "office", p: [105.2, 3.5, 271.6], l: [112, 2.6, 264.4] },
      // then the platform itself, over the whole farm it runs
      { d: 8, moment: "office-map", p: [150, 120, 400], l: [50, 0, 80], fov: 46 },
      { d: momentLength("office-map") - 8, moment: "office-map", p: [160, 165, 440], l: [45, 0, 60] },
      { d: 7, moment: "office-farms", p: [70, 430, 330], l: [40, 0, 40] },
      { d: momentLength("office-farms") - 7, moment: "office-farms", p: [60, 445, 310], l: [40, 0, 42] },
      { d: 7, moment: "office-dashboards", p: [330, 140, 360], l: [40, 0, 40] },
      { d: momentLength("office-dashboards") - 7, moment: "office-dashboards", p: [300, 130, 380], l: [30, 0, 50] },
      { d: momentLength("office-reports"), moment: "office-reports", p: [200, 260, 520], l: [40, 0, 60] },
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
