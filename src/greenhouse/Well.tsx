import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { hoop, ladder, rail, slabM, vcyl } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { rippleNormals } from "../land/Water";
import { GATE, gh } from "./climate";
import { Lamps, Near, pivoted, rotPatch, type Builders, type Lamp } from "../kit/scene";
import { house, room, water } from "./layout";
import type { Puff } from "./Sprites";

// Both wings share this water yard: a deep well with a
// vertical-turbine pump, through a sand filter pair and a flow meter into the open raw-water tank
// (you can watch it pour in from the hero view), and from there through the RO in the fertigation
// room to the covered treated-water tank. The aquifer here is good but hard, with a lot of
// bicarbonate, so RO water feeds the fog nozzles and is blended into the feed.

const Y = house.y;
const { well: W, raw: R, treated: T } = water;
/** The outfall's end, inside the raw tank. */
const OUT = V(R.x + 1.2, Y + R.h + 0.55, R.z + 0.3);

/** A surface turned to face the other way: an open cylinder you look at from within. */
function insideOut(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i + 1), ay = pos.getY(i + 1), az = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, ax, ay, az);
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return g;
}

function tank(b: Builders["p"], x: number, z: number, r: number, h: number, covered: boolean) {
  b.add("concrete", slabM(x - r - 0.5, x + r + 0.5, -0.3, Y + 0.14, z - r - 0.5, z + r + 0.5));
  // bolted galvanised rings, the corrugated bin wall, two stiffeners and the top curb
  b.add("binWall", vcyl(x, z, Y + 0.14, Y + h, r, 40, r, true));
  b.add("galv", hoop(x, z, Y + h, r + 0.03, 0.08, 40));
  b.add("galvDark", hoop(x, z, Y + h * 0.5, r + 0.02, 0.05, 40), hoop(x, z, Y + 0.3, r + 0.04, 0.3, 40));
  // inside: the dark liner, seen from above over the open rim
  if (!covered) b.add("dark", insideOut(vcyl(x, z, Y + 0.15, Y + h - 0.02, r - 0.04, 36, r - 0.04, true)));
  if (covered) {
    b.add("galv", new THREE.ConeGeometry(r + 0.08, 0.7, 40).translate(x, Y + h + 0.35, z));
    b.add("galvDark", vcyl(x, z, Y + h + 0.7, Y + h + 0.85, 0.28, 12));
  }
  // the ladder with its cage, up the side away from the yard, and a guard rail at its head
  const dir = V(0, 0, 1);
  const across = V(1, 0, 0);
  const a = V(x, Y + 0.14, z + r + 0.28);
  ladder(b, a, a.clone().setY(Y + h + 1.1), across, dir, 2.4);
  rail(b, [V(x - 0.8, Y + h + 0.05, z + r - 0.1), V(x + 0.8, Y + h + 0.05, z + r - 0.1)], 1.0, "yellow");
  // the level gauge: float wire and scale on the wall
  b.add("white", box3(x + r * 0.71 - 0.06, x + r * 0.71 + 0.06, Y + 0.5, Y + h - 0.2, z + r * 0.71 - 0.02, z + r * 0.71 + 0.08));
}

export function buildWell(b: Builders) {
  const { p, flat } = b;
  // tanks
  tank(p, R.x, R.z, R.r, R.h, false);
  tank(p, T.x, T.z, T.r, T.h, true);

  // the wellhead on its slab
  const x = W.x, z = W.z;
  p.add("concrete", slabM(x - 2, x + 2.2, -0.3, Y + 0.18, z - 2, z + 2));
  const g = Y + 0.18;
  p.add("blue", vcyl(x, z, g, g + 0.72, 0.3, 18, 0.24)); // discharge head
  p.add("galvDark", vcyl(x, z, g, g + 0.05, 0.42, 18));
  p.add("blue", vcyl(x, z, g + 0.72, g + 1.75, 0.32, 20)); // the hollow-shaft motor
  for (let k = 0; k < 7; k++) p.add("blue", hoop(x, z, g + 0.84 + k * 0.13, 0.35, 0.03, 20));
  p.add("blue", vcyl(x, z, g + 1.75, g + 1.95, 0.34, 20));
  p.add("galv", new THREE.CylinderGeometry(0.34, 0.42, 0.14, 20).translate(x, g + 2.28, z)); // rain cap
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    p.add("galvDark", tube(V(x + Math.cos(a) * 0.3, g + 1.95, z + Math.sin(a) * 0.3), V(x + Math.cos(a) * 0.33, g + 2.22, z + Math.sin(a) * 0.33), 0.012, 4));
  }
  // discharge west: check valve, butterfly, flow meter, gauge, then to the filters
  const py = g + 0.42, pipe = 0.075;
  const fx = 47.2;
  p.add("galv", tube(V(x, py, z), V(fx + 2, py, z), pipe, 12));
  p.add("dark", box3(x - 0.75, x - 0.5, py - 0.13, py + 0.13, z - 0.13, z + 0.13));
  p.add("red", box3(x - 1.02, x - 0.93, py - 0.1, py + 0.32, z - 0.03, z + 0.03));
  p.add("blue", new THREE.CylinderGeometry(0.14, 0.14, 0.28, 14).rotateZ(Math.PI / 2).translate(x - 1.4, py, z));
  p.add("white", box3(x - 1.52, x - 1.28, py + 0.14, py + 0.34, z - 0.09, z + 0.09));
  // sand filters: two vessels on legs, with headers either side
  flat.add("concrete", slabM(fx - 1.6, fx + 2.4, -0.3, Y + 0.08, z - 2.6, z + 1.2));
  for (const dz of [-1.5, 0]) {
    const cz = z + dz;
    p.add("blue", vcyl(fx, cz, Y + 0.45, Y + 1.7, 0.42, 16));
    p.add("blue", new THREE.SphereGeometry(0.42, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(fx, Y + 1.7, cz));
    p.add("blue", new THREE.SphereGeometry(0.42, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(fx, Y + 0.45, cz));
    for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [0, 0.35]]) p.add("galvDark", tube(V(fx + lx, Y + 0.08, cz + lz), V(fx + lx * 0.7, Y + 0.4, cz + lz * 0.7), 0.025, 5));
    p.add("galv", tube(V(fx + 0.4, Y + 1.2, cz), V(fx + 1.0, Y + 1.2, cz), 0.05, 8));
    p.add("galv", tube(V(fx - 0.4, Y + 0.65, cz), V(fx - 1.0, Y + 0.65, cz), 0.05, 8));
  }
  p.add("galv", tube(V(fx + 2, py, z), V(fx + 1.0, Y + 1.2, z), pipe, 10), tube(V(fx + 1.0, Y + 1.2, z + 0.2), V(fx + 1.0, Y + 1.2, z - 1.7), 0.075, 10));
  p.add("galv", tube(V(fx - 1.0, Y + 0.65, z + 0.2), V(fx - 1.0, Y + 0.65, z - 1.7), 0.075, 10));
  // up the tank's side and over the rim, to pour in
  const ux = fx - 1.0, uz = z - 0.75;
  p.add("galv", tube(V(ux, Y + 0.65, uz), V(ux, OUT.y, uz), pipe, 12));
  p.add("galv", tube(V(ux, OUT.y, uz), OUT, pipe, 12));
  p.add("galv", tube(OUT, OUT.clone().setY(OUT.y - 0.28), pipe, 12));
  p.add("galvDark", tube(V(ux, Y, uz + 0.3), V(ux, OUT.y - 0.1, uz + 0.08), 0.03, 6));
  // the well's control panel on its frame, under a hood, and the cable to it
  const vx = x + 1.2, vz = z - 1.5;
  for (const dx of [-0.5, 0.5]) p.add("galv", tube(V(vx + dx, g, vz), V(vx + dx, g + 2.2, vz), 0.035, 8));
  p.add("white", box3(vx - 0.45, vx + 0.45, g + 0.7, g + 1.9, vz + 0.04, vz + 0.32));
  p.add("dark", box3(vx - 0.01, vx + 0.01, g + 0.72, g + 1.88, vz + 0.32, vz + 0.33));
  p.add("galv", new THREE.BoxGeometry(1.3, 0.04, 0.75).rotateX(0.22).translate(vx, g + 2.2, vz + 0.2));
  p.add("dark", tube(V(vx, g + 0.7, vz + 0.2), V(x + 0.3, g + 1.2, z), 0.018, 5));
  // raw tank to treated: outlet pipes along the south, low on sleepers, toward the room
  const low = Y + 0.42;
  p.add("galv", tube(V(R.x + 2.2, low, R.z - R.r + 0.5), V(R.x + 2.2, low, -47.2), 0.07, 10));
  p.add("galv", tube(V(R.x + 2.2, low, -47.2), V(46, low, -47.2), 0.07, 10));
  p.add("white", tube(V(T.x + 2.2, Y + T.h + 0.25, T.z - T.r * 0.4), V(T.x + 2.2, Y + T.h + 0.25, -47.8), 0.04, 8));
  p.add("white", tube(V(T.x + 2.2, Y + T.h + 0.25, -47.8), V(46, Y + T.h + 0.25, -47.8), 0.04, 8));
  p.add("white", tube(V(46, Y + T.h + 0.25, -47.8), V(46.1, Y + 3.6, -47.8), 0.04, 8));
  for (let k = 0; k < 3; k++) p.add("galvDark", box3(R.x + 2.5 + k * 2, R.x + 2.62 + k * 2, Y, low, -47.5, -46.9));
  for (const zz of [-47.8]) p.add("galvDark", tube(V(T.x + 8, Y, zz), V(T.x + 8, Y + T.h + 0.22, zz), 0.04, 6));
  // The treated-water pump sends water to the shared fertigation room through a buried main.
  const pumpZ = -47.2, pumpY = Y + 0.45, buried = -0.65, mainX = T.x + 8;
  p.add("concrete", slabM(T.x + 4.2, T.x + 6.2, -0.3, Y + 0.14, -48.4, -46));
  p.add("blue", tube(V(T.x + 4.5, pumpY, pumpZ), V(T.x + 5.35, pumpY, pumpZ), 0.13, 12));
  p.add("blue", new THREE.CylinderGeometry(0.17, 0.17, 0.14, 16).rotateZ(Math.PI / 2).translate(T.x + 5.35, pumpY, pumpZ));
  const suctionX = T.x + 2.2;
  const suction = V(suctionX, pumpY, T.z - Math.sqrt(T.r ** 2 - (suctionX - T.x) ** 2));
  p.add("blue", tube(suction, V(suctionX, pumpY, pumpZ), 0.08), tube(V(suctionX, pumpY, pumpZ), V(T.x + 4.5, pumpY, pumpZ), 0.08));
  p.add("blue", tube(V(T.x + 5.35, pumpY, pumpZ), V(mainX, pumpY, pumpZ), 0.08), tube(V(mainX, pumpY, pumpZ), V(mainX, buried, pumpZ), 0.08));
  const inletZ = room.z0 + 3.4, inletX = room.x0 - 0.4, inletY = Y + 0.55;
  p.add("blue",
    tube(V(mainX, buried, pumpZ), V(mainX, buried, inletZ), 0.08),
    tube(V(mainX, buried, inletZ), V(inletX, buried, inletZ), 0.08),
    tube(V(inletX, buried, inletZ), V(inletX, inletY, inletZ), 0.08),
    tube(V(inletX, inletY, inletZ), V(room.x0 + 0.9, inletY, inletZ), 0.08),
  );
}

export function wellPuffs(low: boolean): Puff[] {
  const out: Puff[] = [];
  const n = low ? 10 : 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283;
    out.push({ o: [OUT.x + Math.cos(a) * 0.3, Y + R.level + 0.12, OUT.z + Math.sin(a) * 0.3], v: [Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.2], life: 1.6, s0: 0.35, s1: 1.2, gate: GATE.splash, wind: 0.2, alpha: 0.32, tone: 0 });
  }
  return out;
}

export function Well() {
  const mats = useMemo(() => {
    const normals = rippleNormals();
    normals.repeat.set(1.4, 1.4);
    return {
      water: new THREE.MeshPhysicalMaterial({ color: "#47605e", roughness: 0.07, clearcoat: 1, normalMap: normals, normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: 1.2 }),
      fall: new THREE.MeshBasicMaterial({ color: "#e8f1f1", transparent: true, opacity: 0.68, depthWrite: false }),
      foam: new THREE.MeshBasicMaterial({ color: "#f0f4f2", transparent: true, opacity: 0.5, depthWrite: false }),
      fan: rotPatch(new THREE.MeshStandardMaterial({ color: "#2e3134", roughness: 0.5 }), "y", gh.spin, "well-fan"),
    };
  }, []);
  // the motor's cooling fan, turning under the rain cap
  const fanGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.48, 0.015, 0.07).translate(W.x, Y + 0.18 + 2.12, W.z);
    return pivoted(g, W.x, 0, W.z, 0);
  }, []);
  const lamps = useMemo<Lamp[]>(
    () => [
      { at: [W.x + 0.95, Y + 0.18 + 1.7, W.z - 1.5 + 0.335], color: "#3dff7a", on: () => gh.wellOn },
      { at: [W.x + 1.1, Y + 0.18 + 1.7, W.z - 1.5 + 0.335], color: "#ffb020", on: () => !gh.wellOn },
      { at: [W.x + 1.25, Y + 0.18 + 1.7, W.z - 1.5 + 0.335], color: "#ff3030", on: () => false },
    ],
    [],
  );
  useFrame((_, dt) => {
    const n = mats.water.normalMap!;
    const stir = 0.02 + gh.gate[GATE.splash] * 0.05;
    n.offset.x += dt * stir;
    n.offset.y -= dt * stir * 0.7;
    mats.fall.opacity = 0.68 * gh.gate[GATE.splash];
    mats.foam.opacity = 0.42 * gh.gate[GATE.splash];
  });
  const fallTop = OUT.y - 0.28, fallBot = Y + R.level;
  return (
    <group name="gh-well">
      <mesh position={[R.x, Y + R.level, R.z]} material={mats.water} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[R.r - 0.05, 40]} />
      </mesh>
      <mesh position={[OUT.x, (fallTop + fallBot) / 2, OUT.z]} material={mats.fall}>
        <cylinderGeometry args={[0.07, 0.13, fallTop - fallBot, 10, 1, true]} />
      </mesh>
      <mesh position={[OUT.x, fallBot + 0.015, OUT.z]} material={mats.foam} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.85, 20]} />
      </mesh>
      <Near rect={{ x0: W.x - 4, x1: W.x + 4, z0: W.z - 4, z1: W.z + 4 }} r={70}>
        <mesh geometry={fanGeo} material={mats.fan} frustumCulled={false} />
        <Lamps list={lamps} />
      </Near>
    </group>
  );
}
