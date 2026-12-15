import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, hoop, ladder, slabM, vcyl } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { GATE, gh } from "./climate";
import { Lamps, Near, pivoted, rotPatch, type Builders, type Lamp } from "../kit/scene";
import { benchZ, blocks, blockZ, boiler as B, house, sectionOffsets } from "./layout";
import type { Puff } from "./Sprites";

// The heat plant, at the outer end of the service yard: a house with two
// fire-tube hot-water boilers, a tall insulated buffer tank, circulation pumps, and an 18 m
// stack. In winter it feeds the pipe rails. On a July evening one boiler ticks over for the
// packing hall's hot water and to top up the buffer, so a thin plume goes up and the pumps run.
// Beside it, the liquid CO2 tank and its finned vaporiser, frosted white, feeding a low dose
// through the lay-flat tubes between the rows.

const Y = house.y;
const { x0, x1, z0, z1, eave, chimney: C, buffer: T, co2: Q } = B;
const INS = 0.11;
const PUMPS = [0, 1, 2];
const PX = (i: number) => x1 + 1.2 + i * 1.05;
const PZ = z1 - 0.5;

export function buildBoiler({ p, flat }: Builders) {
  flat.add("concrete", slabM(x0 - 1, Q.x + 3, -0.3, Y + 0.07, z0 - 0.5, Q.z + 6));
  building(p, x0, x1, z0, z1, Y, eave, 1.1, true);
  // the two boilers: long white drums on saddles, burner at the front, flue from the back
  for (const bx of [x0 + 4, x0 + 11]) {
    p.add("white", tube(V(bx, Y + 1.55, z0 + 1.6), V(bx, Y + 1.55, z1 - 2.2), 1.15, 24));
    p.add("galvDark", new THREE.CircleGeometry(1.15, 24).rotateY(0).translate(bx, Y + 1.55, z1 - 2.2));
    for (const z of [z0 + 2.6, z1 - 3.2]) p.add("frame", box3(bx - 0.9, bx + 0.9, Y, Y + 0.5, z - 0.15, z + 0.15));
    p.add("blue", box3(bx - 0.42, bx + 0.42, Y + 1.1, Y + 2.0, z1 - 2.2, z1 - 1.3)); // burner
    p.add("yellow", tube(V(bx + 0.5, Y + 1.5, z1 - 1.7), V(bx + 1.5, Y + 0.3, z1 - 1.7), 0.02, 6)); // gas train
    p.add("galv", vcyl(bx, z0 + 2.2, Y + 2.7, Y + eave - 0.5, 0.3, 14));
    p.add("galv", tube(V(bx, Y + eave - 0.5, z0 + 2.2), V(C.x, Y + eave - 0.5, z0 + 2.2), 0.3, 14));
  }
  // the flue duct out along the wall to the stack
  p.add("galv", tube(V(C.x, Y + eave - 0.5, z0 + 2.2), V(C.x, Y + eave - 0.5, C.z), 0.32, 14));
  // the stack: stainless sections on a plinth, with its guys and a ladder
  p.add("concrete", slabM(C.x - 1, C.x + 1, -0.3, Y + 0.4, C.z - 1, C.z + 1));
  p.add("galv", vcyl(C.x, C.z, Y + 0.4, Y + C.h, C.r, 18, C.r * 0.85));
  for (let y = 3; y < C.h; y += 3) p.add("galvDark", hoop(C.x, C.z, Y + y, C.r + 0.015 - (y / C.h) * 0.05, 0.08, 18));
  for (let k = 0; k < 3; k++) {
    const a = 0.6 + (k / 3) * 6.283;
    const ax = C.x + Math.cos(a) * 7, az = C.z + Math.sin(a) * 7;
    p.add("dark", tube(V(C.x, Y + 13, C.z), V(ax, Y + 0.1, az), 0.008, 3));
    p.add("concrete", slabM(ax - 0.25, ax + 0.25, -0.2, Y + 0.15, az - 0.25, az + 0.25));
  }
  ladder(p, V(C.x, Y + 0.4, C.z + C.r + 0.18), V(C.x, Y + 16, C.z + C.r + 0.18), V(1, 0, 0), V(0, 0, 1), 2.6);
  // the buffer tank in its aluminium cladding, bands, and a little weather cap
  p.add("concrete", slabM(T.x - T.r - 0.4, T.x + T.r + 0.4, -0.3, Y + 0.2, T.z - T.r - 0.4, T.z + T.r + 0.4));
  p.add("binWall", vcyl(T.x, T.z, Y + 0.2, Y + T.h, T.r, 28));
  p.add("galv", vcyl(T.x, T.z, Y + T.h, Y + T.h + 0.5, T.r, 28, 0.2));
  for (const y of [1.6, 3.2, 4.8, 6.4]) p.add("galvDark", hoop(T.x, T.z, Y + y, T.r + 0.012, 0.05, 28));
  // circulation pumps on a skid between boiler house and buffer
  p.add("concrete", slabM(x1 + 0.4, PX(2) + 0.6, Y, Y + 0.18, PZ - 0.8, PZ + 0.8));
  for (const i of PUMPS) {
    const x = PX(i);
    p.add("green", vcyl(x, PZ, Y + 0.18, Y + 0.55, 0.14, 12));
    p.add("green", vcyl(x, PZ, Y + 0.55, Y + 1.05, 0.13, 14));
    p.add("galv", tube(V(x, Y + 0.34, PZ - 0.3), V(x, Y + 0.34, PZ + 0.3), INS * 0.7, 10));
    p.add("galvDark", vcyl(x, PZ, Y + 1.05, Y + 1.09, 0.13, 14));
  }
  // Insulated flow and return cross under the driveway, then rise into the aisle.
  for (const i of [0, 1]) {
    const lift = Y + 0.7 + i * 0.32, x = house.x1 + 2.6 + i * 0.4;
    const z = PZ + i * 0.42, end = house.z1 - 3.8;
    const path = [V(x1 + 0.3, lift, z), V(x, lift, z), V(x, -0.8, z),
      V(x, -0.8, end), V(x, lift, end), V(house.x1 - 0.3, lift, end)];
    for (let k = 1; k < path.length; k++) p.add("galv", tube(path[k - 1], path[k], INS, 12));
    // Continue below grade to the supply and return headers at opposite bench ends.
    const nursery = blocks[1], benchEnd = i ? benchZ.z1 : benchZ.z0;
    const ends = sectionOffsets(nursery).map((offset) => blockZ(nursery, benchEnd + offset) - blocks[0].dz);
    p.add("galv", tube(V(x, -0.8, end), V(x, -0.8, Math.min(...ends)), INS, 10));
    for (const z of ends) {
      const riser = house.x1 - 0.5;
      p.add("galv", tube(V(x, -0.8, z), V(riser, -0.8, z), 0.06, 8),
        tube(V(riser, -0.8, z), V(riser, Y + 0.32, z), 0.06, 8),
        tube(V(riser, Y + 0.32, z), V(house.x0 + 1, Y + 0.32, z), 0.06, 8));
    }
  }
  // the CO2: a white vertical tank on legs, safety valves, vaporiser fins, the line to the house
  p.add("concrete", slabM(Q.x - 2, Q.x + 2, -0.3, Y + 0.16, Q.z - 2, Q.z + 2));
  p.add("white", vcyl(Q.x, Q.z, Y + 0.9, Y + Q.h, Q.r, 24));
  p.add("white", new THREE.SphereGeometry(Q.r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(Q.x, Y + Q.h, Q.z));
  p.add("white", new THREE.SphereGeometry(Q.r, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1).translate(Q.x, Y + 0.9, Q.z));
  for (const a of [0.8, 2.9, 5]) p.add("galvDark", tube(V(Q.x + Math.cos(a) * 0.75, Y + 0.16, Q.z + Math.sin(a) * 0.75), V(Q.x + Math.cos(a) * 0.7, Y + 0.9, Q.z + Math.sin(a) * 0.7), 0.05, 6));
  const fx = Q.x - 3.4, fz = Q.z + 3.4;
  p.add("galvDark", slabM(fx - 0.7, fx + 0.7, Y + 0.08, Y + 0.14, fz - 0.7, fz + 0.7));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) p.add("white", box3(fx - 0.6 + i * 0.22, fx - 0.55 + i * 0.22, Y + 0.14, Y + 2.2, fz - 0.6 + j * 0.22, fz - 0.55 + j * 0.22));
  p.add("copper", tube(V(Q.x - 0.6, Y + 0.9, Q.z + 0.6), V(fx + 0.5, Y + 2.25, fz - 0.5), 0.016, 6));
  const feedX = fx - 0.5;
  p.add("copper", tube(V(feedX, Y + 2.25, fz + 0.5), V(feedX, -0.55, fz + 0.5), 0.018, 6),
    tube(V(feedX, -0.55, fz + 0.5), V(feedX, -0.55, house.z1 - 1), 0.018, 6),
    tube(V(feedX, -0.55, house.z1 - 1), V(feedX, Y + 3.5, house.z1 - 1), 0.018, 6));
}

export function plumePuffs(low: boolean): Puff[] {
  const out: Puff[] = [];
  const n = low ? 14 : 28;
  for (let i = 0; i < n; i++) out.push({ o: [C.x, Y + C.h + 0.1, C.z], v: [(i % 3) * 0.06 - 0.06, 1.6 + (i % 5) * 0.08, 0], life: 11, s0: 0.8, s1: 6.5, gate: GATE.plume, wind: 0.6, alpha: 0.24, tone: 1 });
  return out;
}

export function co2Puffs(low: boolean): Puff[] {
  const fx = Q.x - 3.4, fz = Q.z + 3.4;
  const out: Puff[] = [];
  for (let i = 0; i < (low ? 4 : 8); i++) out.push({ o: [fx + ((i % 3) - 1) * 0.5, Y + 0.25, fz + ((i % 2) - 0.5) * 0.9], v: [0.05, -0.01, 0.05], life: 3.4, s0: 0.6, s1: 1.6, gate: GATE.co2, wind: 0.12, alpha: 0.3, tone: 0 });
  return out;
}

export function Boiler() {
  const mat = useMemo(() => rotPatch(new THREE.MeshStandardMaterial({ color: "#d6d7d3", metalness: 0.4, roughness: 0.45 }), "y", gh.spin, "pump"), []);
  // the pumps' cooling fans, running under their cowls' open tops
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const i of PUMPS) for (const a of [0, 1.05, 2.1]) parts.push(pivoted(new THREE.BoxGeometry(0.22, 0.008, 0.035).rotateY(a).translate(PX(i), Y + 1.11, PZ), PX(i), 0, PZ, 1));
    return mergeGeometries(parts);
  }, []);
  const lamps = useMemo<Lamp[]>(
    () => [
      { at: [x0 + 3.6, Y + 1.8, z1 - 1.28], color: "#3dff7a", on: () => true },
      { at: [x0 + 3.8, Y + 1.8, z1 - 1.28], color: "#ff8a30", on: () => Math.sin(gh.t * 2.8) > -0.6 }, // flame
      { at: [x0 + 10.6, Y + 1.8, z1 - 1.28], color: "#ffb020", on: () => true }, // standby
      { at: [Q.x - 0.5, Y + 1.5, Q.z + 0.9], color: "#3dff7a", on: () => Math.sin(gh.t * 0.4) > -0.8, size: 0.04 }, // dosing valve
      ...PUMPS.map((i): Lamp => ({ at: [PX(i), Y + 0.8, PZ + 0.15], color: "#3dff7a", on: () => i !== 2 })),
    ],
    [],
  );
  return (
    <Near rect={{ x0, x1: Q.x + 3, z0, z1: Q.z + 6 }} r={70}>
      <mesh geometry={geo} material={mat} frustumCulled={false} />
      <Lamps list={lamps} />
    </Near>
  );
}
