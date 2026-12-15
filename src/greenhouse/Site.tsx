import * as THREE from "three";
import { gate } from "../kit/build";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { lampPost } from "../kit/furniture";
import { box3, tube, V, type Pt } from "../kit/geo";
import { signBoard, type SignText } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { Near, type Builders } from "../kit/scene";
import { doorHeight, fanWallSlots, fenceLine as F, hall, house, room, spanX, water } from "./layout";

// What ties the zone together: the estate's security fence, with tube gates standing open on the
// cross road; the signs, Persian first; the roller doors'
// head boxes and house numbers; downpipes off the gutters into a drain along the fan wall; and
// lamp posts round the yard.

const Y = house.y;
const { doors } = fanWallSlots();

export const SIGNS: { at: Pt; facing: number; t: SignText; w?: number; h?: number; low?: number; shared?: true }[] = [
  { at: [10.5, -32.6], facing: Math.PI / 2, t: { fa: "مجتمع گلخانه‌ای", en: "GREENHOUSE COMPLEX", faLines: ["گوجه و خیار · ۲ هکتار", "ورود با مجوز · ضدعفونی کفش الزامی"], enLines: ["Tomato & cucumber · 2 ha", "Permit only · disinfect footwear"] } },
  { at: [-12, -74.4], facing: Math.PI / 2, t: { fa: "سالن ۱ · گوجه", en: "HOUSE 1 · TOMATO", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [14, -74.4], facing: Math.PI / 2, t: { fa: "سالن ۲ · خیار", en: "HOUSE 2 · CUCUMBER", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [water.well.x + 2.6, water.well.z + 1.7], facing: Math.PI / 2, t: { fa: "آبرسانی مشترک", en: "SHARED WATER SUPPLY", faLines: ["گلخانه‌های الف و ب", "چاه عمیق · برق فشار قوی"], enLines: ["Greenhouses A and B", "Deep well · high voltage"] }, w: 2.2, h: 1.5, low: 0.7, shared: true },
  { at: [room.x0 - 1.2, room.z1 + 1.2], facing: Math.PI / 2, t: { fa: "اتاق تغذیه", en: "FERTIGATION ROOM", faLines: ["مواد شیمیایی · فقط افراد مجاز"], enLines: ["Chemicals · authorised only"] }, w: 2, h: 1.5, low: 0.7 },
  { at: [hall.x1 + 2.2, hall.z1 + 2], facing: Math.PI / 2, t: { fa: "سالن بسته‌بندی", en: "PACKING HALL", faLines: ["بارانداز · تحویل محصول"], enLines: ["Dock · produce dispatch"] }, w: 2.2, h: 1.65, low: 0.8 },
  { at: [55, -150.4], facing: Math.PI / 2, t: { fa: "موتورخانه و دی‌اکسید کربن", en: "BOILER HOUSE · CO2", faLines: ["گاز تحت فشار · سیگار ممنوع"], enLines: ["Gas under pressure · no smoking"] }, w: 2.2, h: 1.65, low: 0.8 },
];

export const lampSpots: Pt[] = [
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

export function buildSite({ p, flat }: Builders) {
  // the fence, with a gap on the cross road for the gate
  const line: Pt[] = [
    [F.gate - F.gateWidth / 2, F.z1],
    [F.x0, F.z1],
    [F.x0, F.z0],
    [F.x1, F.z0],
    [F.x1, F.z1],
    [F.gate + F.gateWidth / 2, F.z1],
  ];
  const strips = fenceStrips();
  securityFence(p, strips, line);
  const gy = (x: number, z: number) => V(x, groundAt(x, z), z);
  gate(p, gy(F.gate - F.gateWidth / 2, F.z1), 5.2, Math.PI / 2 - 0.1 + Math.PI, 1.8);
  gate(p, gy(F.gate + F.gateWidth / 2, F.z1), 5.2, -Math.PI / 2 + 0.1, 1.8);

  buildHouseTrim({ p, flat });
  // lamp posts
  for (const [x, z] of lampSpots) lampPost(p, x, z, Y);
  // the signs: posts and backing here, the faces apart
  const boards = SIGNS.map((s) => signBoard(p, s.at[0], s.at[1], s.facing, s.t, s.w, s.h, s.low));
  return { strips: strips.chain, boards };
}

export function Site({ strips, boards }: { strips: THREE.BufferGeometry[]; boards: { geo: THREE.BufferGeometry; tex: THREE.Texture }[] }) {
  const mat = fenceMaterials().chain;
  const rect = { x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1 };
  return (
    <group name="gh-site">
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
