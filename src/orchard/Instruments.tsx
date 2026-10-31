import * as THREE from "three";
import { vcyl } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { signBoard, type SignText } from "../kit/signs";
import type { Builders } from "../kit/scene";
import { groundAt } from "../land/terrain";
import { crossAlley, headland, southSections as S } from "./layout";

// What the agronomist reads, all of it small and seen only close up. Pheromone traps hung in the
// canopy (codling moth flies in July here, and their catches time the sprays); soil-moisture probe
// stations, a tube in the root zone wired to a logger on a post, in each main zone (the farm's one
// weather station serves the whole site, so there isn't a second); a board at the head of each block.

const TRAPS: [number, number][] = [
  [-178.5, -150],
  [-133, -170],
  [-112, -130],
  [-157.5, -70],
  [-210, -150],
  [-210, -70],
  [-126, -92],
  // the south orchard
  [-210, 25],
  [-136, 25],
  [-210, 95],
  [-136, 95],
];
const PROBES: [number, number, string][] = [
  [-140, -146.4, "main"],
  [-168, -82.4, "golab"],
  [-224, -150.4, "net"],
  [-224, 25.6, "s1"],
  [-140, 95.6, "s1"],
];

const M9 = { faLines: ["۳٫۵ × ۱٫۲۵ متر · قطره‌ای"], enLines: ["3.5 × 1.25 m · drip irrigated"] };
const BOARDS: { at: [number, number]; facing: number; t: SignText }[] = [
  { at: [-224, S[0].z1 + 0.9], facing: Math.PI / 2, t: { fa: "قطعه ۵ · رد دلیشس", en: "BLOCK 5 · RED DELICIOUS", ...M9 } },
  { at: [-140, S[0].z1 + 0.9], facing: Math.PI / 2, t: { fa: "قطعه ۶ · گلدن دلیشس", en: "BLOCK 6 · GOLDEN DELICIOUS", ...M9 } },
  { at: [-224, S[1].z0 - 0.9], facing: -Math.PI / 2, t: { fa: "قطعه ۷ · فوجی", en: "BLOCK 7 · FUJI", ...M9 } },
  { at: [-126, S[1].z0 - 0.9], facing: -Math.PI / 2, t: { fa: "قطعه ۸ · رد دلیشس", en: "BLOCK 8 · RED DELICIOUS", ...M9 } },
  { at: [-140, crossAlley.z0 + 0.9], facing: Math.PI / 2, t: { fa: "قطعه ۳ · سیب رد و گلدن", en: "BLOCK 3 · RED & GOLDEN", faLines: ["۳٫۵ × ۱٫۲۵ متر · کائولین"], enLines: ["3.5 × 1.25 m · kaolin"] } },
  { at: [-168, crossAlley.z1 - 0.9], facing: -Math.PI / 2, t: { fa: "قطعه ۴ · گلاب زودرس", en: "BLOCK 4 · EARLY GOLAB", faLines: ["در حال برداشت"], enLines: ["Harvest in progress"] } },
  { at: [-224, crossAlley.z0 + 0.9], facing: Math.PI / 2, t: { fa: "قطعه ۱ · زیر تور ضد تگرگ", en: "BLOCK 1 · UNDER HAIL NET", faLines: ["۳٫۵ × ۱٫۲۵ متر"], enLines: ["3.5 × 1.25 m"] } },
  { at: [-224, headland.front + 0.9], facing: Math.PI / 2, t: { fa: "قطعه ۲ · زیر تور ضد تگرگ", en: "BLOCK 2 · UNDER HAIL NET", faLines: ["۳٫۵ × ۱٫۲۵ متر"], enLines: ["3.5 × 1.25 m"] } },
  { at: [-119, crossAlley.z1 - 0.9], facing: -Math.PI / 2, t: { fa: "پس از سمپاشی: ورود ممنوع", en: "RECENTLY SPRAYED", faLines: ["ورود فقط با لباس حفاظتی"], enLines: ["Entry in protective clothing only"] } },
];

export function buildInstruments({ p }: Builders) {
  // the traps: a white delta on a hanger, the sticky floor orange, a tag
  for (const [x, z] of TRAPS) {
    const y = groundAt(x, z) + 1.95;
    p.add("white", new THREE.CylinderGeometry(0.0, 0.13, 0.12, 3, 1, true).rotateZ(Math.PI / 2).scale(1.6, 1, 1).translate(x + 0.5, y, z));
    p.add("orange", box3(x + 0.3, x + 0.7, y - 0.07, y - 0.06, z - 0.09, z + 0.09));
    p.add("dark", tube(V(x + 0.5, y, z), V(x + 0.5, y + 0.22, z), 0.003, 3));
  }
  // the probe stations
  for (const [x0, z] of PROBES) {
    const x = x0 + 0.25;
    const g = groundAt(x, z);
    p.add("galv", vcyl(x, z, g, g + 1.8, 0.03, 6));
    p.add("white", box3(x - 0.14, x + 0.14, g + 1.05, g + 1.45, z - 0.06, z + 0.06));
    p.add("blue", new THREE.BoxGeometry(0.44, 0.02, 0.32).rotateX(-0.6).translate(x, g + 1.75, z + 0.08));
    p.add("dark", vcyl(x + 0.1, z + 0.02, g + 1.45, g + 1.85, 0.006, 4));
    // the probes themselves, with a cable back to the post: at 30 and 60 cm
    p.add("white", vcyl(x - 0.8, z, g - 0.1, g + 0.1, 0.03, 8), vcyl(x - 0.8, z + 0.25, g - 0.1, g + 0.1, 0.03, 8));
    p.add("yellow", vcyl(x - 0.8, z, g + 0.1, g + 0.13, 0.035, 8), vcyl(x - 0.8, z + 0.25, g + 0.1, g + 0.13, 0.035, 8));
    p.add("dark", tube(V(x - 0.8, g + 0.08, z), V(x, g + 1.05, z), 0.005, 3), tube(V(x - 0.8, g + 0.08, z + 0.25), V(x, g + 1.05, z), 0.005, 3));
  }
  return BOARDS.map((s) => signBoard(p, s.at[0], s.at[1], s.facing, s.t, 1.7, 1.25, 0.7));
}
