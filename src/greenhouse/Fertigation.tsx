import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, hoop, slabM, vcyl, type SP } from "../kit/build";
import { bar, box3, Parts, tube, V } from "../kit/geo";
import { signTexture } from "../kit/signs";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { gh } from "./climate";
import { Bars, hash2, Lamps, Near, pivoted, rotPatch, type Builders, type Lamp } from "../kit/scene";
import { aisle, bridgeX, gutterY, house, room, rows, spanX } from "./layout";

// The fertigation room, the heart of a soilless house. Under the translucent canopy in front, in
// their bunds: the A and B stock tanks with their agitators, the acid tank (hard water needs a
// steady dose of acid to bring the bicarbonates down) in its own bund, and the micronutrient tank.
// In the room behind, open to the canopy: the dosing unit (mixing tank, four venturi lines with
// their rotameters, duplicated EC and pH probes, its controller), the disc filter bank, the two
// irrigation pumps, the RO rack, the fog's high-pressure pump, the eight zone valves. From here a
// pipe bridge carries the feed to the house, where a header along the cross aisle serves each zone.

const Y = house.y;
const { x0, x1, z0, zRoom, z1, eave } = room;
const STOCK = [
  { x: x0 + 3.2, band: "blue", name: "A" },
  { x: x0 + 6.8, band: "green", name: "B" },
  { x: x0 + 10.4, band: "orange", name: "M" },
  { x: x0 + 14.4, band: "red", name: "ACID" },
] as const;
const ZS = -48.3;
const VALVE = (i: number) => V(x0 + 2.2 + i * 0.75, Y + 1.5, z0 + 0.32);
export const ROOM_PANEL = { x: x0 + 8.8, y: Y + 1.8, z: z0 + 0.36 };

export function buildRoom({ p, flat }: Builders) {
  flat.add("concrete", slabM(x0 - 0.5, x1 + 0.5, -0.3, Y + 0.09, z0, z1 + 0.5));
  building(p, x0, x1, z0, zRoom, Y, eave, 0.95, true);
  // the canopy over the stock tanks: steel posts and purlins (its translucent sheet is drawn apart)
  for (const x of [x0, x0 + 6, x0 + 12, x1]) p.add("frame", vcyl(x, z1 - 0.1, Y, Y + 3.6, 0.07, 8), tube(V(x, Y + 3.6, z1 - 0.1), V(x, Y + eave - 0.05, zRoom), 0.05, 6));
  p.add("frame", tube(V(x0, Y + 3.6, z1 - 0.1), V(x1, Y + 3.6, z1 - 0.1), 0.06, 8));
  // the bunds
  const wall = (a: number, b: number, c: number, d: number) => {
    const h = Y + 0.45, t = 0.1;
    p.add("concrete", slabM(a, b, Y, h, c, c + t), slabM(a, b, Y, h, d - t, d), slabM(a, a + t, Y, h, c, d), slabM(b - t, b, Y, h, c, d));
  };
  wall(x0 + 1.5, x0 + 12.2, ZS - 1.8, ZS + 1.8);
  wall(x0 + 12.7, x0 + 16.1, ZS - 1.8, ZS + 1.8);
  // the stock tanks, white poly with a coloured band, agitator motor on a bridge, suction line
  for (const t of STOCK) {
    const r = 1.2, h = 2.5;
    p.add("white", vcyl(t.x, ZS, Y + 0.1, Y + h, r, 24));
    p.add("white", vcyl(t.x, ZS, Y + h, Y + h + 0.26, r, 24, r * 0.25));
    p.add(t.band, hoop(t.x, ZS, Y + h * 0.82, r + 0.012, 0.22, 24));
    p.add("galvDark", box3(t.x - 0.6, t.x + 0.6, Y + h + 0.26, Y + h + 0.32, ZS - 0.06, ZS + 0.06));
    p.add("blue", vcyl(t.x, ZS, Y + h + 0.32, Y + h + 0.68, 0.11, 12));
    p.add("dark", tube(V(t.x, Y + 0.4, ZS - r), V(t.x, Y + 0.4, zRoom + 0.4), 0.025, 6));
    p.add("dark", tube(V(t.x, Y + 0.4, zRoom + 0.4), V(x0 + 6.8, Y + 1.0, z0 + 1.6), 0.018, 5));
  }
  // the dosing unit, on a stainless skid in the room
  const dx = x0 + 6.8, dz = z0 + 1.6;
  p.add("galv", box3(dx - 1.5, dx + 1.5, Y + 0.09, Y + 0.25, dz - 0.75, dz + 0.75));
  p.add("galv", vcyl(dx - 0.8, dz, Y + 0.25, Y + 1.45, 0.48, 18), new THREE.SphereGeometry(0.48, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(dx - 0.8, Y + 1.45, dz));
  p.add("galv", box3(dx - 0.2, dx + 1.4, Y + 0.25, Y + 1.8, dz - 0.05, dz + 0.05)); // back plate
  for (let k = 0; k < 4; k++) {
    const x = dx + 0.05 + k * 0.33;
    p.add("white", tube(V(x, Y + 0.45, dz + 0.1), V(x, Y + 0.7, dz + 0.1), 0.03, 8));
    p.add("glass", tube(V(x, Y + 0.72, dz + 0.1), V(x, Y + 1.32, dz + 0.1), 0.028, 8));
    p.add("white", tube(V(x, Y + 1.34, dz + 0.1), V(x, Y + 1.5, dz + 0.1), 0.03, 8));
  }
  p.add("white", box3(dx - 0.05, dx + 1.3, Y + 1.5, Y + 1.78, dz + 0.05, dz + 0.17)); // EC and pH housing
  for (const k of [0.2, 0.55, 0.9, 1.25]) p.add("dark", vcyl(dx + k - 0.05, dz + 0.11, Y + 1.78, Y + 1.98, 0.018, 8));
  p.add("blue", tube(V(dx - 1.4, Y + 0.55, dz), V(dx - 1.3, Y + 0.55, dz + 0.55), 0.14, 12));
  // the disc filters: red cylinders on a manifold
  const fx = x0 + 11;
  p.add("blue", tube(V(fx - 0.2, Y + 0.45, z0 + 1.2), V(fx + 3.4, Y + 0.45, z0 + 1.2), 0.08, 10));
  p.add("blue", tube(V(fx - 0.2, Y + 1.2, z0 + 1.2), V(fx + 3.4, Y + 1.2, z0 + 1.2), 0.08, 10));
  for (let k = 0; k < 4; k++) p.add("red", tube(V(fx + 0.3 + k * 0.85, Y + 0.45, z0 + 1.2), V(fx + 0.3 + k * 0.85, Y + 1.2, z0 + 1.2), 0.12, 12));
  // the two irrigation pumps
  for (const k of [0, 1]) {
    const px = x0 + 11 + k * 1.8, pz = z0 + 3.5;
    p.add("galvDark", box3(px - 0.25, px + 0.25, Y + 0.09, Y + 0.25, pz - 0.7, pz + 0.7));
    p.add("blue", tube(V(px, Y + 0.5, pz - 0.6), V(px, Y + 0.5, pz + 0.15), 0.17, 12));
    p.add("blue", new THREE.CylinderGeometry(0.2, 0.2, 0.15, 14).rotateX(Math.PI / 2).translate(px, Y + 0.5, pz + 0.32));
    p.add("galv", tube(V(px, Y + 0.72, pz + 0.32), V(px, Y + 1.2, z0 + 1.28), 0.05, 8));
  }
  // the RO rack: a steel frame with six white membranes, blue cartridge filters at its end
  const rx = x1 - 3.4, rz = z0 + 1.3;
  for (const x of [rx - 0.2, rx + 3.0]) for (const z of [rz - 0.35, rz + 0.35]) p.add("frame", vcyl(x, z, Y + 0.09, Y + 2.2, 0.03, 6));
  for (const y of [0.25, 2.2]) p.add("frame", box3(rx - 0.2, rx + 3, Y + y - 0.03, Y + y, rz - 0.38, rz + 0.38));
  for (let i = 0; i < 6; i++) {
    const y = Y + 0.65 + (i % 3) * 0.55, z = rz + (i < 3 ? -0.18 : 0.18);
    p.add("white", tube(V(rx - 0.15, y, z), V(rx + 2.95, y, z), 0.09, 12));
  }
  p.add("blue", vcyl(rx + 0.2, rz + 0.8, Y + 0.25, Y + 1.0, 0.1, 10), vcyl(rx + 0.6, rz + 0.8, Y + 0.25, Y + 1.0, 0.1, 10));
  // the fog's high-pressure pump: motor, plunger head, pulsation vessel
  const hx = x0 + 1.6, hz = z0 + 3.4;
  p.add("galv", box3(hx - 0.8, hx + 0.8, Y + 0.09, Y + 0.28, hz - 0.5, hz + 0.5));
  p.add("blue", tube(V(hx - 0.7, Y + 0.55, hz), V(hx + 0.05, Y + 0.55, hz), 0.17, 12));
  p.add("dark", box3(hx + 0.05, hx + 0.55, Y + 0.3, Y + 0.72, hz - 0.2, hz + 0.2));
  p.add("galv", vcyl(hx + 0.3, hz + 0.35, Y + 0.28, Y + 1.2, 0.08, 10));
  p.add("galv", tube(V(hx + 0.3, Y + 1.2, hz + 0.35), V(bridgeX - 1, Y + 3.3, z0 + 0.5), 0.012, 5));
  // the zone valves along the back wall, and their manifold
  p.add("blue", tube(V(x0 + 2, Y + 1.15, z0 + 0.3), V(x0 + 8.2, Y + 1.15, z0 + 0.3), 0.07, 10));
  for (let i = 0; i < 8; i++) {
    const v = VALVE(i);
    p.add("red", box3(v.x - 0.1, v.x + 0.1, Y + 1.25, Y + 1.5, z0 + 0.2, z0 + 0.4));
    p.add("dark", vcyl(v.x, z0 + 0.3, Y + 1.5, Y + 1.72, 0.05, 8));
    p.add("blue", tube(V(v.x, Y + 1.15, z0 + 0.3), V(v.x, Y + 1.25, z0 + 0.3), 0.04, 6));
    p.add("blue", tube(V(v.x, Y + 1.72, z0 + 0.3), V(v.x, Y + 3.4, z0 + 0.3), 0.035, 6));
  }
  // the cabinets: MCC, and the climate computer in the middle
  p.add("white", box3(x0 + 7.9, x0 + 11, Y + 0.09, Y + 2.3, z0 + 0.12, z0 + 0.42));
  p.add("dark", box3(x0 + 8.9, x0 + 8.91, Y + 0.2, Y + 2.2, z0 + 0.42, z0 + 0.43));

  // the service drop from the transformer pole to the room
  p.add("dark", tube(V(65, Y + 8.6, -40), V(64, Y + eave, zRoom - 2), 0.012, 4));
  p.add("galvDark", vcyl(63.8, zRoom - 2, Y + eave, Y + eave + 1.2, 0.03, 6));

  // the pipe bridge over the concrete strip to the house
  for (const z of [z0 - 5, z0 - 11, z0 - 16.5]) {
    for (const dx2 of [-0.5, 0.5]) p.add("galvDark", tube(V(bridgeX + dx2, Y, z), V(bridgeX + dx2, Y + 4.3, z), 0.05, 6));
    p.add("galvDark", tube(V(bridgeX - 0.6, Y + 4.3, z), V(bridgeX + 0.6, Y + 4.3, z), 0.05, 6));
  }
  const zIn = house.z1;
  p.add("blue", tube(V(bridgeX - 0.25, Y + 4.42, z0), V(bridgeX - 0.25, Y + 4.42, zIn - 0.3), 0.08, 10));
  p.add("galv", tube(V(bridgeX + 0.25, Y + 4.38, z0), V(bridgeX + 0.25, Y + 4.38, zIn - 0.3), 0.02, 6));
  p.add("blue", tube(V(bridgeX - 0.25, Y + 4.42, z0), V(bridgeX - 0.25, Y + 3.45, z0), 0.08, 10));
  p.add("blue", tube(V(bridgeX - 0.25, Y + 3.45, z0 + 0.3), V(x0 + 2, Y + 3.45, z0 + 0.3), 0.08, 10));
  p.add("blue", tube(V(bridgeX - 0.25, Y + 4.42, aisle.z0 + 0.3), V(bridgeX - 0.25, Y + 0.5, aisle.z0 + 0.3), 0.08, 10));
}

function buildInside() {
  const p: SP = new Parts<SiteFinish>();
  // the feed header along the cross aisle: a valve head for each zone, a branch to each row
  const hz = aisle.z0 + 0.3, hy = Y + 0.5;
  p.add("blue", tube(V(house.x0 + 0.5, hy, hz), V(house.x1 - 0.5, hy, hz), 0.07, 8));
  for (let zone = 0; zone < 8; zone++) {
    const x = spanX(zone * 2) + house.span;
    p.add("red", box3(x - 0.14, x + 0.14, hy - 0.14, hy + 0.14, hz - 0.14, hz + 0.14));
    p.add("dark", vcyl(x, hz, hy + 0.14, hy + 0.3, 0.05, 8));
  }
  // the drain collector along the rows' ends (the leachate is measured, then reused)
  p.add("white", tube(V(house.x0 + 0.5, Y + 0.3, hz - 0.3), V(house.x1 - 0.5, Y + 0.3, hz - 0.3), 0.055, 8));
  return p.build();
}

const FLOAT = new THREE.BoxGeometry(0.035, 0.05, 0.035);

export function Room() {
  const sm = siteMaterials();
  const mats = useMemo(() => {
    return {
      sheet: new THREE.MeshStandardMaterial({ color: "#e9eee8", roughness: 0.4, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
      mixer: rotPatch(new THREE.MeshStandardMaterial({ color: "#8b9194", metalness: 0.6, roughness: 0.4 }), "y", gh.spin, "mixer"),
      float: new THREE.MeshBasicMaterial({ color: "#ff6a3a" }),
    };
  }, []);
  const inside = useMemo(buildInside, []);
  const branches = useMemo(() => {
    const hz = aisle.z0 + 0.3;
    const list: THREE.Matrix4[] = rows.map((r) => bar(V(r.x, Y + 0.5, hz), V(r.x + 0.08, Y + gutterY + 0.13, hz - 0.8), 0.022));
    const drains = rows.map((r) => bar(V(r.x, Y + gutterY - 0.05, hz - 0.8), V(r.x, Y + 0.3, hz - 0.3), 0.03));
    return { list, drains };
  }, []);
  // agitator shafts: a visible coupling turning on each stock tank
  const mixGeo = useMemo(() => {
    const parts = STOCK.map((t) => pivoted(new THREE.BoxGeometry(0.28, 0.03, 0.04).translate(t.x, Y + 3.2, ZS), t.x, 0, ZS, 1));
    return mergeGeometries(parts);
  }, []);
  const labels = useMemo(
    () =>
      STOCK.map((t) => ({
        x: t.x,
        tex: signTexture(
          t.name === "A"
            ? { fa: "مخزن کود A", en: "STOCK A", faLines: ["کلسیم · آهن"], enLines: ["Calcium · iron"] }
            : t.name === "B"
              ? { fa: "مخزن کود B", en: "STOCK B", faLines: ["فسفات · سولفات"], enLines: ["Phosphate · sulphate"] }
              : t.name === "M"
                ? { fa: "ریزمغذی", en: "MICRONUTRIENT", faLines: ["روی · منگنز · بور"], enLines: ["Zinc · manganese · boron"] }
                : { fa: "اسید · خطر", en: "ACID · DANGER", faLines: ["دستکش و عینک الزامی"], enLines: ["Gloves & goggles required"] },
        ),
      })),
    [],
  );
  const lamps = useMemo<Lamp[]>(() => {
    const l: Lamp[] = [];
    for (let i = 0; i < 8; i++) {
      const v = VALVE(i);
      l.push({ at: [v.x, Y + 1.85, z0 + 0.32], color: "#3dff7a", on: () => gh.zone === i });
    }
    const dx = x0 + 6.8, dz = z0 + 1.6;
    for (let k = 0; k < 4; k++) l.push({ at: [dx + 0.05 + k * 0.33, Y + 1.62, dz + 0.18], color: "#ffb020", on: () => gh.dosing });
    l.push({ at: [x0 + 11 + 0, Y + 0.8, z0 + 3.5], color: "#3dff7a", on: () => gh.dosing });
    l.push({ at: [x0 + 12.8, Y + 0.8, z0 + 3.5], color: "#ffb020", on: () => !gh.dosing });
    l.push({ at: [x0 + 1.6, Y + 0.9, z0 + 3.0], color: "#3dff7a", on: () => gh.gate[0] > 0.1 || gh.gate[1] > 0.1 });
    return l;
  }, []);
  const floatRef = useMemo(() => ({ current: null as THREE.InstancedMesh | null }), []);
  useFrame(() => {
    const m = floatRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const dx = x0 + 6.8, dz = z0 + 1.6;
    for (let k = 0; k < 4; k++) {
      const wob = gh.dosing ? 0.4 + 0.12 * Math.sin(gh.t * 7 + k * 1.9) + hash2(k, 3) * 0.2 : 0;
      o.position.set(dx + 0.05 + k * 0.33, Y + 0.75 + wob, dz + 0.1);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const sheet = useMemo(() => {
    const len = Math.hypot(z1 - zRoom, eave - 3.6);
    return new THREE.PlaneGeometry(x1 - x0 + 0.4, len).rotateX(-Math.PI / 2 + Math.atan2(eave - 3.6, z1 - zRoom)).translate((x0 + x1) / 2, Y + (eave + 3.6) / 2 + 0.07, (zRoom + z1) / 2);
  }, []);
  return (
    <group name="gh-fertigation">
      <mesh geometry={sheet} material={mats.sheet} renderOrder={2} />
      <Near rect={{ x0, x1, z0, z1 }} r={65}>
        <mesh geometry={mixGeo} material={mats.mixer} frustumCulled={false} />
        <Lamps list={lamps} />
        <instancedMesh ref={(m) => void (floatRef.current = m)} args={[FLOAT, mats.float, 4]} frustumCulled={false} />
        {labels.map((l, i) => (
          <mesh key={i} position={[l.x, Y + 1.25, ZS + 1.215]}>
            <planeGeometry args={[1.1, 0.82]} />
            <meshStandardMaterial map={l.tex} roughness={0.6} />
          </mesh>
        ))}
      </Near>
      <Near rect={{ x0: house.x0, x1: house.x1, z0: aisle.z0, z1: aisle.z1 }} r={55}>
        {[...inside].map(([k, g]) => (
          <mesh key={k} geometry={g} material={sm[k]} />
        ))}
        <Bars list={branches.list} material={sm.dark} />
        <Bars list={branches.drains} material={sm.white} />
      </Near>
    </group>
  );
}
