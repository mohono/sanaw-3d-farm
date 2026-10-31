import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { gate, posts, stripGeometry, vcyl } from "./build";
import { fieldB, pivotRadius, weatherPlot, yard, yardLane, yardPlan } from "./layout";
import { signBoard, type SignText } from "../kit/signs";
import { Parts, tube, V } from "../kit/geo";
import { chainLinkTexture, siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import type { Pt } from "./layout";

// The farm's own fences and its signs. Round the grain yard, a 2.1 m chain-link security fence
// with tube gates standing open where the trucks come in off the main road and leave for the
// farm road. Field signs at the field entrances, at the yard gate and on the weather station's
// enclosure. (The estate's boundary fence is the estate's own: see src/estate.)

const ha = ((Math.PI * pivotRadius * pivotRadius) / 10000).toFixed(1);
/** The signs: where each stands, which way it faces, what it says. */
const SIGNS: { at: Pt; facing: number; t: SignText }[] = [
  { at: [100.8, 30], facing: Math.PI, t: { fa: "مزرعه الف", en: "FIELD A", faLines: ["گندم آبی · 6.1 هکتار", "برداشت در حال انجام"], enLines: ["Irrigated wheat · 6.1 ha", "Harvest in progress"] } },
  { at: [fieldB.x1 + 2.4, 160], facing: 0, t: { fa: "مزرعه ب · پیوت ۱", en: "FIELD B · PIVOT 1", faLines: [`ذرت · ${ha} هکتار آبی`, "چاه و ایستگاه پمپاژ: آن طرف جاده"], enLines: [`Maize · ${ha} ha irrigated`, "Well & pumps: across the road"] } },
  { at: [100.4, -171], facing: Math.PI, t: { fa: "انبار غله", en: "GRAIN YARD", faLines: ["باسکول در ادامه مسیر", "رانندگان به اتاق باسکول مراجعه کنند"], enLines: ["Weighbridge ahead", "Drivers report to the scale house"] } },
  { at: [weatherPlot.x + 2.4, weatherPlot.z + weatherPlot.size / 2 + 0.05], facing: Math.PI / 2, t: { fa: "ایستگاه هواشناسی", en: "WEATHER STATION", faLines: ["ایستگاه مرجع مزرعه", "ورود افراد متفرقه ممنوع"], enLines: ["Site reference station", "Authorised access only"] } },
  { at: [yardLane.scaleX - 13.5, yardLane.z + 3.4], facing: Math.PI, t: { fa: "باسکول", en: "WEIGHBRIDGE", faLines: ["آهسته · روی باسکول توقف کنید"], enLines: ["Dead slow · stop on the deck"] } },
  { at: [yardPlan.office.x1 - 1.6, yardPlan.office.z1 + 2.7], facing: Math.PI / 2, t: { fa: "دفتر مزرعه", en: "FARM OFFICE", faLines: ["مدیریت مزرعه · پذیرش"], enLines: ["Farm management · Reception"] } },
  { at: [yardPlan.fuel.x - 5.4, yardPlan.fuel.z + 2.6], facing: Math.PI / 2, t: { fa: "جایگاه سوخت", en: "DIESEL", faLines: ["استعمال دخانیات ممنوع", "موتور را خاموش کنید"], enLines: ["No smoking · no naked flames", "Engine off while refuelling"] } },
];

function build() {
  const p = new Parts<SiteFinish>();
  const strips: THREE.BufferGeometry[] = [];

  // the grain yard's security fence, open where the truck lane runs in and out
  const x0 = yard.x0 - 0.5, x1 = yard.x1 + 0.5, z0 = yard.z0, z1 = yard.z1 + 0.5;
  const lane = yardLane.z;
  const yardLine: Pt[] = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
  const gaps: [Pt, number][] = [
    [[x0, lane + 4], 20],
    [[x1, z1 - 8], 26],
  ];
  for (const run of posts(yardLine, 3, gaps)) {
    run.forEach((q, i) => p.add("galv", vcyl(q.x, q.z, q.y - 0.4, q.y + 2.15, i === 0 || i === run.length - 1 ? 0.06 : 0.04, 8)));
    for (let i = 0; i < run.length - 1; i++) p.add("galv", tube(run[i].clone().setY(run[i].y + 2.1), run[i + 1].clone().setY(run[i + 1].y + 2.1), 0.025, 6));
    strips.push(stripGeometry({ pts: run, h: 2.05 }));
  }
  // the gates, standing open into the yard
  const gy = (x: number, z: number) => V(x, groundAt(x, z), z);
  gate(p, gy(x0, lane + 4 - 10), 4.6, -0.25, 1.8);
  gate(p, gy(x0, lane + 4 + 10), 4.6, 0.25, 1.8);
  gate(p, gy(x1, z1 - 8 - 13), 5.5, Math.PI + 0.3, 1.8);

  // the signs: two posts and a board, each facing its approach
  const boards = SIGNS.map((sg) => signBoard(p, sg.at[0], sg.at[1], sg.facing, sg.t));
  return { parts: p.build(), strips, boards };
}

export function FarmFences() {
  const { parts, strips, boards } = useMemo(build, []);
  const sm = siteMaterials();
  const chain = useMemo(() => new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, color: "#c9cdd0" }), []);
  useEffect(() => refreshShadows(), []);

  return (
    <group name="farm-fences">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {strips.map((g, i) => (
        <mesh key={i} geometry={g} material={chain} receiveShadow />
      ))}
      {boards.map((b, i) => (
        <mesh key={"s" + i} geometry={b.geo}>
          <meshStandardMaterial map={b.tex} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}
