import { building, gate, hoop, pitchedRoof, rail, slabM, vcyl } from "../kit/build";
import { beam, box3, drum, tube, V } from "../kit/geo";
import { signBoard } from "../kit/signs";
import { groundAt } from "../land/terrain";
import type { Tier } from "../perf";
import { barns, paddocks, dairy, dairyGate, names, parlor, passage, calfPens, trough } from "./layout";
import { Site, Structure } from "./Site";
import { Sheep } from "./Sheep";
import { DairyStations } from "./DairyStations";
import { Herd } from "./Herd";
import { vehicle } from "./vehicles";

function build() {
  const yard = new Site(),
    p = yard.p,
    ground = groundAt(passage, dairyGate),
    y = ground + 0.12;
  yard.yard(dairy, dairyGate, true);
  yard.boards.push(
    signBoard(
      p,
      dairy.x0 - 2,
      dairyGate - 8,
      Math.PI,
      { ...names.livestock, faLines: ["گاو شیری و شیردوشی"], enLines: ["Dairy herd & milking parlor"] },
      3.2,
      2.4,
    ),
  );
  const point = (x: number, z: number) => V(x, y, z);
  const slab = (x0: number, x1: number, z0: number, z1: number) => p.add("concrete", slabM(x0, x1, y - 0.31, y, z0, z1));
  for (const b of barns) {
    const { x0, x1, z0, z1 } = b,
      z = (z0 + z1) / 2;
    slab(x0, x1, z0, z1);
    pitchedRoof(p, x0, x1, z0, z1, y + 4.7, 2.35);
    for (let i = 0; i <= 8; i++) {
      const x = x0 + ((x1 - x0) * i) / 8;
      for (const side of [z0, z1]) {
        p.add(
          "frame",
          vcyl(x, side, y, y + 4.75, 0.115, 8),
          beam(V(x, y + 4.64, side), V(x, y + 6.97, z), 0.14),
          beam(V(x, y + 4.64, z), V(x, y + 5.73, (z + side) / 2), 0.08),
        );
      }
      p.add("galvDark", tube(V(x, y + 4.64, z0), V(x, y + 4.64, z1), 0.09, 8));
      if (i % 2 === 1) p.add("lamp", vcyl(x, z, y + 4.26, y + 4.62, 0.32, 10, 0.06));
    }
    for (const side of [z0, z1]) p.add("teal", box3(x0 - 0.42, x1 + 0.42, y + 4.32, y + 4.59, side - 0.45, side + 0.45));
    // Bedded stalls with bent steel dividers, facing a concrete feed alley.
    for (let i = 0; i < 30; i++) {
      const x = x0 + 1 + i * 1.48;
      yard.paint(i % 2 ? "#b69a57" : "#c4a765", box3(x, x + 1.4, y, y + 0.105, z0 + 0.4, z0 + 3.6));
      p.add(
        "galv",
        tube(V(x, y + 0.4, z0 + 0.6), V(x, y + 0.4, z0 + 3.3), 0.038),
        tube(V(x, y + 0.4, z0 + 3.3), V(x, y + 1.28, z0 + 3.3), 0.038),
        tube(V(x, y + 1.28, z0 + 3.3), V(x, y + 1.28, z0 + 0.6), 0.038),
      );
    }
    rail(p, [point(x0, z0 + 0.55), point(x1, z0 + 0.55)], 1.35, "galvDark");
    for (const dz of [1.32, 2.14]) p.add("concrete", slabM(x0 + 1, x1 - 1, y, y + 0.47, z1 - dz - 0.06, z1 - dz + 0.06));
    yard.paint("#a58a43", box3(x0 + 1, x1 - 1, y + 0.03, y + 0.36, z1 - 2.07, z1 - 1.39));
    p.add("galv", tube(V(x0, y + 1.55, z1 - 2.15), V(x1, y + 1.55, z1 - 2.15), 0.035));
    for (let x = x0 + 2; x < x1; x += 8) p.add("galv", vcyl(x, z1 - 2.15, y, y + 1.57, 0.044, 8));
  }
  // Fenced exercise pens along the open fronts leave the central passage clear.
  for (const { x0, x1, z0, z1 } of paddocks) {
    yard.paint("#b49a68", box3(x0, x1, ground - 0.06, ground + 0.04, z0, z1));
    const corner = (x: number, z: number) => V(x, ground, z);
    rail(p, [corner(x0, z0), corner(x0, z1), corner(x1 - 4, z1)], 1.4, "galvDark");
    rail(p, [corner(x1, z1), corner(x1, z0), corner(x0, z0)], 1.4, "galvDark");
    gate(p, corner(x1 - 4, z1), 4, 0, 1.4);
  }
  // The livestock passage leads from the pasture into the aisle between the barns.
  for (const s of [-1, 1]) {
    const x = passage + s * 4;
    rail(p, [V(x, ground, dairy.z0), V(x, ground, 220), V(x + s * 5, ground, 220)], 1.35, "galvDark");
  }
  gate(p, V(passage - 4, ground, dairy.z0), 3.8, Math.PI / 2 - 0.12);
  const t = trough;
  p.add("galvDark", box3(t.x0, t.x1, ground, ground + 0.55, t.z, t.z + 1.12));
  p.add("water", box3(t.x0 + 0.09, t.x1 - 0.09, ground + 0.55, ground + 0.57, t.z + 0.09, t.z + 1.03));
  for (let x = t.x0; x <= t.x1; x += 2.75) p.add("galv", vcyl(x, t.z + 1, ground, ground + 1.18, 0.05, 8));

  // A double milking line with a central aisle, overhead pipes and hanging clusters.
  const { x0, x1, z0, z1 } = parlor;
  slab(x0, x1, z0, z1);
  building(p, x0, x1, z0, z1, y, 4.2, 1.52, true);
  p.add("teal", box3(x0, x1, y + 3.7, y + 4.19, z1 - 0.1, z1 + 0.22));
  for (const x of [x0 + 0.2, x0 + 9, x0 + 18, x1 - 0.2]) {
    p.add("frame", vcyl(x, z1, y, y + 4.15, 0.113));
    p.add("lamp", box3(x - 0.17, x + 0.17, y + 3.78, y + 4.04, z1 + 0.22, z1 + 0.33));
  }
  yard.boards.push(
    signBoard(
      p,
      x0 + 12,
      z1 + 2,
      Math.PI / 2,
      { fa: "شیردوشی", en: "MILKING PARLOR", faLines: ["خط دو ردیفه"], enLines: ["Double milking line"] },
      2.4,
      1.8,
    ),
  );
  for (const z of [z0 + 5, z0 + 12]) {
    const robotic = z === z0 + 12;
    for (const height of [1.16, 2.46])
      p.add("galv", tube(V(x0 + 1, y + height, z), V(robotic && height < 2 ? x1 - 9 : x1 - 1, y + height, z), 0.067));
    for (let i = 0; i < (robotic ? 6 : 9); i++) {
      const x = x0 + 1.4 + i * 2.9;
      rail(p, [point(x, z - 1.2), point(x + 1.3, z + 1.2)], 1.25, "galvDark");
      p.add("galv", vcyl(x, z, y, y + 2.55, 0.034));
      p.add("teal", box3(x + 0.5, x + 0.94, y + 1.72, y + 2.45, z - 0.11, z + 0.11));
      p.add("dark", vcyl(x + 0.72, z, y + 0.85, y + 1.8, 0.037));
      for (const offset of [-0.12, -0.04, 0.04, 0.12]) p.add("galv", vcyl(x + 0.72 + offset, z, y + 0.59, y + 0.89, 0.035, 7));
    }
  }
  for (const x of [x0 + 6, x0 + 14]) {
    p.add(
      "galv",
      vcyl(x, z0 - 5, ground, ground + 4.9, 2.1),
      vcyl(x, z0 - 5, ground + 4.9, ground + 5.5, 2.1, 24, 0.44),
      tube(V(x, y + 1, z0 - 5), V(x, y + 1, z0 + 1), 0.09),
    );
    p.add("teal", hoop(x, z0 - 5, y + 3.86, 2.12, 0.25));
  }
  // Calf pens with individual shelters.
  slab(445, 474, 268, 283);
  for (const x of calfPens) {
    yard.paint("#c4a765", box3(x - 2.8, x + 2.8, y, y + 0.01, 269, 280));
    building(p, x - 2.3, x + 2.3, 269, 273, y, 2, 0.82, true);
    rail(p, [point(x - 3.1, 269), point(x - 3.1, 282), point(x + 3.1, 282), point(x + 3.1, 269), point(x - 3.1, 269)], 1.15, "galv");
    p.add("blue", vcyl(x + 1.3, 281.5, y, y + 0.46, 0.28));
  }
  // The feed store has three tiers of round bales.
  building(p, 501, 516, 261, 272, ground, 5.2, 1.34, true);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 8 - j; i++) {
      const x = 502.5 + 1.65 * i + 0.825 * j,
        h = ground + 0.79 + 1.42 * j;
      yard.paint(j === 1 ? "#c59b4c" : "#deb968", drum(x, h, 270.4, 0.798, 2.24));
      for (const z of [269.8, 271]) p.add("wood", drum(x, h, z, 0.804, 0.038));
      yard.paint("#af8945", drum(x, h, 271.53, 0.18, 0.03));
    }
  vehicle(yard, "milk", 439, ground, 252);
  vehicle(yard, "mixer", 481, ground, 250);
  return yard.finish();
}
export function Dairy({ tier }: { tier: Tier }) {
  return (
    <>
      <Structure build={build} />
      <Herd tier={tier} />
      <DairyStations />
      <Sheep tier={tier} />
    </>
  );
}
