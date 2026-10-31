import { useMemo } from "react";
import * as THREE from "three";
import { gate, posts, stripGeometry, vcyl } from "../farm/build";
import { box3, tube, V } from "../kit/geo";
import { signBoard, type SignText } from "../kit/signs";
import { chainLinkTexture } from "../kit/site";
import { groundAt } from "../land/terrain";
import { Near, type Builders } from "./kit";
import { doorHeight, fanWallSlots, fenceLine as F, hall, house, room, spanX, water } from "./layout";
import type { Pt } from "../farm/layout";

// What ties the zone together: the security fence in the same chain-link as the grain yard's,
// with tube gates standing open on the main track; the signs, Persian first; the roller doors'
// head boxes and house numbers; downpipes off the gutters into a drain along the fan wall; and
// lamp posts round the yard.

const Y = house.y;
const { doors } = fanWallSlots();

const SIGNS: { at: Pt; facing: number; t: SignText; w?: number; h?: number; low?: number }[] = [
  { at: [10.5, -32.6], facing: Math.PI / 2, t: { fa: "مجتمع گلخانه‌ای", en: "GREENHOUSE COMPLEX", faLines: ["گوجه و خیار · ۱ هکتار", "ورود با مجوز · ضدعفونی کفش الزامی"], enLines: ["Tomato & cucumber · 1 ha", "Permit only · disinfect footwear"] } },
  { at: [-12, -74.4], facing: Math.PI / 2, t: { fa: "سالن ۱ · گوجه", en: "HOUSE 1 · TOMATO", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [14, -74.4], facing: Math.PI / 2, t: { fa: "سالن ۲ · خیار", en: "HOUSE 2 · CUCUMBER", faLines: ["درها را بسته نگه دارید"], enLines: ["Keep the doors shut"] }, w: 2.2, h: 1.6, low: 0.8 },
  { at: [water.well.x + 2.6, water.well.z + 1.7], facing: Math.PI / 2, t: { fa: "چاه عمیق", en: "DEEP WELL", faLines: ["پمپ توربینی · برق فشار قوی"], enLines: ["Turbine pump · high voltage"] }, w: 1.8, h: 1.35, low: 0.7 },
  { at: [room.x0 - 1.2, room.z1 + 1.2], facing: Math.PI / 2, t: { fa: "اتاق تغذیه", en: "FERTIGATION ROOM", faLines: ["مواد شیمیایی · فقط افراد مجاز"], enLines: ["Chemicals · authorised only"] }, w: 2, h: 1.5, low: 0.7 },
  { at: [hall.x1 + 2.2, hall.z1 + 2], facing: Math.PI / 2, t: { fa: "سالن بسته‌بندی", en: "PACKING HALL", faLines: ["بارانداز · تحویل محصول"], enLines: ["Dock · produce dispatch"] }, w: 2.2, h: 1.65, low: 0.8 },
  { at: [55, -150.4], facing: Math.PI / 2, t: { fa: "موتورخانه و دی‌اکسید کربن", en: "BOILER HOUSE · CO2", faLines: ["گاز تحت فشار · سیگار ممنوع"], enLines: ["Gas under pressure · no smoking"] }, w: 2.2, h: 1.65, low: 0.8 },
];

const lampSpots: Pt[] = [
  [-17, -67],
  [26.5, -67],
  [-17, -33.5],
  [26.5, -33],
];

export function buildSite({ p }: Builders) {
  // the fence, with a gap on the main track for the gate
  const line: Pt[] = [
    [F.gate - F.gateWidth / 2, F.z1],
    [F.x0, F.z1],
    [F.x0, F.z0],
    [F.x1, F.z0],
    [F.x1, F.z1],
    [F.gate + F.gateWidth / 2, F.z1],
  ];
  const strips: THREE.BufferGeometry[] = [];
  for (const run of posts(line, 3)) {
    run.forEach((q, i) => p.add("galv", vcyl(q.x, q.z, q.y - 0.4, q.y + 2.15, i === 0 || i === run.length - 1 ? 0.06 : 0.04, 8)));
    for (let i = 0; i < run.length - 1; i++) p.add("galv", tube(run[i].clone().setY(run[i].y + 2.1), run[i + 1].clone().setY(run[i + 1].y + 2.1), 0.025, 6));
    strips.push(stripGeometry({ pts: run, h: 2.05 }));
  }
  const gy = (x: number, z: number) => V(x, groundAt(x, z), z);
  gate(p, gy(F.gate - F.gateWidth / 2, F.z1), 5.2, Math.PI / 2 - 0.1 + Math.PI, 1.8);
  gate(p, gy(F.gate + F.gateWidth / 2, F.z1), 5.2, -Math.PI / 2 + 0.1, 1.8);

  // the roller doors' head boxes
  for (const d of doors) p.add("galvDark", box3(d - 1.6, d + 1.6, Y + doorHeight, Y + doorHeight + 0.35, house.z1 - 0.14, house.z1 + 0.22));
  // downpipes from the gutters and the drain along the fan wall
  for (let s = 0; s <= house.spans; s += 2) {
    const x = spanX(s);
    p.add("white", tube(V(x + 0.09, Y + house.gutter - 0.1, house.z1 + 0.12), V(x + 0.09, Y + 0.12, house.z1 + 0.12), 0.05, 8));
  }
  p.add("dark", box3(house.x0, house.x1, Y + 0.05, Y + 0.07, house.z1 + 4, house.z1 + 4.35));
  // lamp posts
  for (const [x, z] of lampSpots) {
    p.add("galv", vcyl(x, z, Y, Y + 7, 0.07, 8, 0.05));
    p.add("galv", tube(V(x, Y + 7, z), V(x, Y + 7, z + 0.6), 0.03, 6));
    p.add("lamp", box3(x - 0.14, x + 0.14, Y + 6.9, Y + 7, z + 0.35, z + 0.75));
  }
  // the signs: posts and backing here, the faces apart
  const boards = SIGNS.map((s) => signBoard(p, s.at[0], s.at[1], s.facing, s.t, s.w, s.h, s.low));
  return { strips, boards };
}

export function Site({ strips, boards }: { strips: THREE.BufferGeometry[]; boards: { geo: THREE.BufferGeometry; tex: THREE.Texture }[] }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, color: "#c9cdd0" }), []);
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
