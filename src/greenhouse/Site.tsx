import { useMemo } from "react";
import { gate, slabM } from "../kit/build";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { lampPost } from "../kit/furniture";
import { box3, Parts, tube, V, type Pt } from "../kit/geo";
import { signBoard, type SignText } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { Near, type Builders } from "../kit/scene";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { blocks, blockZ, boiler, bridgeX, intake, doorHeight, fanWallSlots, fenceLine as F, fogHeight, hall, house, mistHeight, room, rowZ, sectionOffsets, spanX, water } from "./layout";

// What ties the zone together: the estate's security fence, with tube gates standing open toward
// the main road; the signs, Persian first; the roller doors'
// head boxes and house numbers; downpipes off the gutters into a drain along the fan wall; and
// lamp posts round the yard.

const Y = house.y;
const { doors } = fanWallSlots();

const SIGNS: { at: Pt; facing: number; t: SignText; w?: number; h?: number; low?: number; compartment?: 0 | 1 }[] = [
  { at: [-12, -74.4], compartment: 0, facing: Math.PI / 2, t: { fa: "سالن ۱ · گوجه", en: "BAY 1 · TOMATO", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [14, -74.4], compartment: 1, facing: Math.PI / 2, t: { fa: "سالن ۲ · خیار", en: "BAY 2 · CUCUMBER", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [water.well.x + 2.6, water.well.z + 1.7], facing: Math.PI / 2, t: { fa: "آبرسانی مشترک", en: "SHARED WATER SUPPLY", faLines: ["تولید و نشاپروری", "چاه عمیق · برق فشار قوی"], enLines: ["Production & nursery", "Deep well · high voltage"] }, w: 2.2, h: 1.5, low: 0.7 },
  { at: [room.x0 - 1.2, room.z1 + 1.2], facing: Math.PI / 2, t: { fa: "اتاق تغذیه", en: "FERTIGATION ROOM", faLines: ["مواد شیمیایی · فقط افراد مجاز"], enLines: ["Chemicals · authorised only"] }, w: 2, h: 1.5, low: 0.7 },
  { at: [hall.x1 + 2.2, hall.z1 + 2], facing: Math.PI / 2, t: { fa: "سالن بسته‌بندی", en: "PACKING HALL", faLines: ["بارانداز · تحویل محصول"], enLines: ["Dock · produce dispatch"] }, w: 2.2, h: 1.65, low: 0.8 },
  { at: [55, boiler.z1 + 6], facing: Math.PI / 2, t: { fa: "موتورخانه و دی‌اکسید کربن", en: "BOILER HOUSE · CO2", faLines: ["گاز تحت فشار · سیگار ممنوع"], enLines: ["Gas under pressure · no smoking"] }, w: 2.2, h: 1.65, low: 0.8 },
];

const lampSpots: Pt[] = [
  [-17, -67],
  [26.5, -67],
  [-17, -33.5],
  [26.5, -33],
];

/** What every block's fan wall carries: the roller doors' head boxes, the downpipes off the gutters and the drain along the wall. */
export function buildHouseTrim({ p }: Builders) {
  for (const d of doors) p.add("galvDark", box3(d - 1.6, d + 1.6, Y + doorHeight, Y + doorHeight + 0.35, house.z1 - 0.14, house.z1 + 0.22));
  for (let s = 0; s <= house.spans; s += 2) {
    const x = spanX(s);
    p.add("white", tube(V(x + 0.09, Y + house.gutter - 0.1, house.z1 + 0.12), V(x + 0.09, Y + 0.12, house.z1 + 0.12), 0.05, 8));
  }
  p.add("dark", box3(house.x0, house.x1, Y + 0.05, Y + 0.07, house.z1 + 4, house.z1 + 4.35));
}

function buildSite() {
  const p = new Parts<SiteFinish>();
  // The front pump supplies one overhead line, with drops to both nursery sections.
  const x = bridgeX + 0.25, inlet = blockZ(blocks[0], house.z1 - 0.3);
  const drops = sectionOffsets(blocks[1]).map((offset) => blockZ(blocks[1], rowZ.z1 + offset));
  p.add("galv", tube(V(x, Y + 4.38, inlet), V(x, fogHeight + 0.1, inlet), 0.02, 6),
    tube(V(x, fogHeight + 0.1, inlet), V(x, fogHeight + 0.1, Math.min(...drops)), 0.02, 6));
  for (const z of drops) p.add("galv", tube(V(x, fogHeight + 0.1, z), V(x, mistHeight + 0.1, z), 0.02, 6));
  for (const x of [house.x0, house.x1])
    p.add("concrete", slabM(x - 0.2, x + 0.2, -0.5, Y + house.knee, intake.z0, intake.z1));
  p.add("concrete", slabM(house.x0, house.x1, -0.5, Y + 0.04, intake.z0, intake.z1));
  const north = F.gateZ - F.gateWidth / 2, south = F.gateZ + F.gateWidth / 2;
  const line: Pt[] = [
    [F.x1, north], [F.x1, F.z0], [F.x0, F.z0],
    [F.x0, F.z1], [F.x1, F.z1], [F.x1, south],
  ];
  const strips = fenceStrips();
  securityFence(p, strips, line);
  for (const z of [north, south]) {
    const angle = z === north ? Math.PI - 0.1 : Math.PI + 0.1;
    gate(p, V(F.x1, groundAt(F.x1, z), z), F.gateWidth / 2 - 0.3, angle, 1.8);
  }

  for (const [x, z] of lampSpots) lampPost(p, x, blockZ(blocks[0], z), Y);
  const boards = blocks.flatMap((b) => {
    return SIGNS.filter((s) => !b.flip || s.compartment !== undefined).map((s) => {
      const number = b.flip && s.compartment !== undefined ? b.houses[s.compartment] : undefined;
      const t = number ? { ...s.t, fa: `سالن ${number} · نشاپروری`, en: `BAY ${number} · NURSERY` } : s.t;
      return signBoard(p, s.at[0], blockZ(b, s.at[1]), b.flip ? -s.facing : s.facing, t, s.w, s.h, s.low);
    });
  });
  boards.push(signBoard(p, F.x1 + 0.5, north - 2, 0, { fa: "مجتمع گلخانه‌ای", en: "GREENHOUSE COMPLEX", faLines: ["تولید و نشاپروری · ۳ هکتار", "ورود با مجوز · ضدعفونی کفش الزامی"], enLines: ["Crops & nursery · 3 ha", "Permit only · disinfect footwear"] }));
  return { parts: p.build(), strips: strips.chain, boards };
}

export function Site() {
  const { parts, strips, boards } = useMemo(buildSite, []);
  const sm = siteMaterials();
  const mat = fenceMaterials().chain;
  const rect = { x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1 };
  return (
    <group name="gh-site">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {strips.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} />
      ))}
      <Near rect={rect} r={110}>
        {boards.map((b, i) => (
          <mesh key={i} geometry={b.geo}>
            <meshStandardMaterial map={b.tex} roughness={0.6} />
          </mesh>
        ))}
      </Near>
    </group>
  );
}
