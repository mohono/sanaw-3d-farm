import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { gate, posts, strainer, stripGeometry, vcyl } from "./build";
import { fieldB, pivotRadius, weatherPlot, yard, yardLane, yardPlan } from "./layout";
import { signBoard, type SignText } from "../kit/signs";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, Parts, plain, tube, V } from "../kit/geo";
import { chainLinkTexture, siteMaterials, wovenWireTexture, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import type { Pt } from "./layout";

// The farm's boundaries and its signs. Along the river side, the property line: woven field
// fence on green steel posts every 4 m, with timber strainer assemblies (two posts, a brace
// rail and a diagonal tie wire) at the ends and every hundred metres, a barbed strand on top.
// Round the grain yard, a 2.1 m chain-link security fence with tube gates standing open where
// the trucks come in off the east track and leave for the farm road. Field signs at the field
// entrances, at the yard gate and on the weather station's enclosure.

const ha = ((Math.PI * pivotRadius * pivotRadius) / 10000).toFixed(1);
/** The signs: where each stands, which way it faces, what it says. */
const SIGNS: { at: Pt; facing: number; t: SignText }[] = [
  { at: [100.8, 30], facing: Math.PI, t: { fa: "مزرعه الف", en: "FIELD A", faLines: ["گندم آبی · 6.1 هکتار", "برداشت در حال انجام"], enLines: ["Irrigated wheat · 6.1 ha", "Harvest in progress"] } },
  { at: [346.2, 4], facing: Math.PI, t: { fa: "مزرعه ب · پیوت ۱", en: "FIELD B · PIVOT 1", faLines: [`ذرت · ${ha} هکتار آبی`, "چاه و ایستگاه پمپاژ: گوشه جنوب‌غربی"], enLines: [`Maize · ${ha} ha irrigated`, "Well & pumps: SW corner"] } },
  { at: [100.4, -171], facing: Math.PI, t: { fa: "انبار غله", en: "GRAIN YARD", faLines: ["باسکول در ادامه مسیر", "رانندگان به اتاق باسکول مراجعه کنند"], enLines: ["Weighbridge ahead", "Drivers report to the scale house"] } },
  { at: [weatherPlot.x + 2.4, weatherPlot.z + weatherPlot.size / 2 + 0.05], facing: Math.PI / 2, t: { fa: "ایستگاه هواشناسی", en: "WEATHER STATION", faLines: ["ایستگاه مرجع مزرعه", "ورود افراد متفرقه ممنوع"], enLines: ["Site reference station", "Authorised access only"] } },
  { at: [yardLane.scaleX - 13.5, yardLane.z + 3.4], facing: Math.PI, t: { fa: "باسکول", en: "WEIGHBRIDGE", faLines: ["آهسته · روی باسکول توقف کنید"], enLines: ["Dead slow · stop on the deck"] } },
  { at: [yardPlan.office.x1 - 1.6, yardPlan.office.z1 + 2.7], facing: Math.PI / 2, t: { fa: "دفتر مزرعه", en: "FARM OFFICE", faLines: ["مدیریت مزرعه · پذیرش"], enLines: ["Farm management · Reception"] } },
  { at: [yardPlan.fuel.x - 5.4, yardPlan.fuel.z + 2.6], facing: Math.PI / 2, t: { fa: "جایگاه سوخت", en: "DIESEL", faLines: ["استعمال دخانیات ممنوع", "موتور را خاموش کنید"], enLines: ["No smoking · no naked flames", "Engine off while refuelling"] } },
];

function build() {
  const p = new Parts<SiteFinish>();
  const strips: { geo: THREE.BufferGeometry; kind: "woven" | "chain" }[] = [];
  const barbed: THREE.Vector3[][] = [];

  // the property line along the river side, from the back fence to the front fence
  const east: Pt[] = [
    [fieldB.x1 + 10, -183],
    [fieldB.x1 + 10, 144],
  ];
  for (const run of posts(east, 4)) {
    run.forEach((q, i) => i % 25 !== 0 && i !== run.length - 1 && p.add("green", box3(q.x - 0.03, q.x + 0.03, q.y - 0.4, q.y + 1.35, q.z - 0.025, q.z + 0.025)));
    for (let i = 0; i < run.length - 1; i += 25) strainer(p, run[i], V(0, 0, Math.sign(run[run.length - 1].z - run[0].z)));
    strainer(p, run[run.length - 1], V(0, 0, -Math.sign(run[run.length - 1].z - run[0].z)));
    strips.push({ geo: stripGeometry({ pts: run, h: 1.15 }), kind: "woven" });
    barbed.push(run.map((q) => q.clone().setY(q.y + 1.32)));
  }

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
    strips.push({ geo: stripGeometry({ pts: run, h: 2.05 }), kind: "chain" });
  }
  // the gates, standing open into the yard
  const gy = (x: number, z: number) => V(x, groundAt(x, z), z);
  gate(p, gy(x0, lane + 4 - 10), 4.6, -0.25, 1.8);
  gate(p, gy(x0, lane + 4 + 10), 4.6, 0.25, 1.8);
  gate(p, gy(x1, z1 - 8 - 13), 5.5, Math.PI + 0.3, 1.8);

  // the signs: two posts and a board, each facing its approach
  const boards = SIGNS.map((sg) => signBoard(p, sg.at[0], sg.at[1], sg.facing, sg.t));
  return { parts: p.build(), strips, barbed, boards };
}

export function FarmFences() {
  const { parts, strips, barbed, boards } = useMemo(build, []);
  const sm = siteMaterials();
  const mats = useMemo(() => {
    const woven = wovenWireTexture();
    return {
      woven: new THREE.MeshStandardMaterial({ map: woven, alphaMap: woven, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.55, color: "#c3c6c2" }),
      chain: new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, color: "#c9cdd0" }),
    };
  }, []);
  const barbedGeo = useMemo(() => mergeGeometries(barbed.flatMap((line) => line.slice(1).map((b, i) => plain(tube(line[i], b, 0.005, 3))))), [barbed]);
  useEffect(() => refreshShadows(), []);

  return (
    <group name="farm-fences">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {strips.map((s, i) => (
        <mesh key={i} geometry={s.geo} material={s.kind === "woven" ? mats.woven : mats.chain} receiveShadow />
      ))}
      <mesh geometry={barbedGeo} material={sm.dark} />
      {boards.map((b, i) => (
        <mesh key={"s" + i} geometry={b.geo}>
          <meshStandardMaterial map={b.tex} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}
