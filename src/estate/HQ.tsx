import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { building, slabM, vcyl, type SP } from "../kit/build";
import { buildPickup, buildSedan, pickup, sedan } from "../farm/pickupModel";
import { Near } from "../kit/scene";
import { lampPost } from "../kit/furniture";
import { box3, Parts, tube, V } from "../kit/geo";
import { Blob, carPark } from "../kit/parked";
import { figureGeometry, NECK, peopleMaterial, STAFF, type Look, type Pose } from "../kit/people";
import { FARM_NAME, paintedTexture, signBoard, TEAL } from "../kit/signs";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { wind, WIND_DIR } from "../land/wind";
import { refreshShadows } from "../perf";
import { hedgeGeometry, hedgeMaterial } from "./hedge";
import { hq, type Pt } from "./layout";

// The estate's headquarters, just inside the main gate and east of the main road, where anyone
// arriving meets the farm first: the gatehouse with its raised barrier, then the office with its
// entrance on the visitors' car park, the farm's flag, and beyond them the owner's house in its
// hedged garden, with a pool (حوض) in front of the porch. Everything in the estate's one way of
// building: ivory cladding, grey roofs, and the teal only where it marks the farm itself.

const { office, parking, gatehouse, garden, house, pool, flag } = hq;
const levelAt = (r: { x0: number; x1: number; z0: number; z1: number }) => groundAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);

/** A window in a wall: the glass, with a sill and a head. `face` is the wall's outward direction: along x or z. */
function windowIn(p: SP, face: "x+" | "x-" | "z+" | "z-", at: number, along: number, y0: number, y1: number, half: number) {
  const out = face.endsWith("+") ? 1 : -1, d = (t: number) => [at, at + out * t].sort((a, b) => a - b) as [number, number];
  if (face.startsWith("z")) {
    p.add("glass", box3(along - half, along + half, y0, y1, ...d(0.04)));
    p.add("white", box3(along - half - 0.08, along + half + 0.08, y0 - 0.1, y0, ...d(0.09)));
    p.add("white", box3(along - half - 0.08, along + half + 0.08, y1, y1 + 0.08, ...d(0.07)));
  } else {
    const [x0, x1] = d(0.04), [sx0, sx1] = d(0.09), [hx0, hx1] = d(0.07);
    p.add("glass", box3(x0, x1, y0, y1, along - half, along + half));
    p.add("white", box3(sx0, sx1, y0 - 0.1, y0, along - half - 0.08, along + half + 0.08));
    p.add("white", box3(hx0, hx1, y1, y1 + 0.08, along - half - 0.08, along + half + 0.08));
  }
}

function buildOffice(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, rise } = office;
  const g = levelAt(office), y = g + 0.14, cx = (x0 + x1) / 2;
  flat.add("concrete", slabM(x0 - 0.5, x1 + 0.5, g - 0.3, y, z0 - 0.5, z1 + 0.5));
  building(p, x0, x1, z0, z1, y, eave, rise, true);
  // Leave the central doorway clear through the full thickness of the facade.
  p.add("clad", slabM(x0, cx - 1.1, y, y + eave, z1 - .12, z1),
    slabM(cx + 1.1, x1, y, y + eave, z1 - .12, z1),
    slabM(cx - 1.1, cx + 1.1, y + 2.5, y + eave, z1 - .12, z1));
  // the long south front on the car park: windows either side of the entrance
  for (let x = x0 + 2.2; x < x1 - 1; x += 3.1) if (Math.abs(x - cx) > 2.6) windowIn(p, "z+", z1, x, y + 1, y + 2.75, 0.95);
  for (let x = x0 + 3; x < x1 - 1; x += 5.5) windowIn(p, "z-", z0, x, y + 1.7, y + 2.75, 0.8);
  for (const z of [z0 + 4, z1 - 4]) {
    windowIn(p, "x-", x0, z, y + 1, y + 2.75, 0.95);
    windowIn(p, "x+", x1, z, y + 1, y + 2.75, 0.95);
  }
  // Glass doors swung open under the canopy.
  for (const x of [cx - 1.1, cx + 1.1]) {
    p.add("glass", box3(x - .025, x + .025, y, y + 2.5, z1, z1 + 1.08));
    p.add("frame", box3(x - .04, x + .04, y, y + 2.5, z1 + 1.06, z1 + 1.12));
  }
  p.add("frame", box3(cx - 1.18, cx + 1.18, y + 2.5, y + 2.62, z1, z1 + 0.07));
  for (const s of [-1, 1]) p.add("frame", box3(cx + s * 1.1 - 0.06, cx + s * 1.1 + 0.06, y, y + 2.5, z1, z1 + 0.07));
  p.add("teal", box3(cx - 2.6, cx + 2.6, y + 3.05, y + 3.25, z1, z1 + 2.8));
  for (const s of [-1, 1]) p.add("teal", vcyl(cx + s * 2.4, z1 + 2.6, y, y + 3.05, 0.08, 10));
  flat.add("concrete", slabM(cx - 2.6, cx + 2.6, g - 0.2, y, z1, z1 + 2.8), slabM(cx - 1.4, cx + 1.4, g - 0.2, g + 0.06, z1 + 2.8, parking.z0));
  // the air conditioning, on the shaded north wall
  for (const x of [x0 + 6, x0 + 13, x0 + 20]) {
    p.add("white", box3(x - 0.45, x + 0.45, y + 0.1, y + 0.8, z0 - 0.5, z0 - 0.02));
    p.add("dark", new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14).rotateX(Math.PI / 2).translate(x, y + 0.45, z0 - 0.505));
  }
}

function buildCarPark(p: SP, flat: SP) {
  const { x0, x1, z0, z1 } = parking;
  const g = levelAt(parking);
  // the bays along the north side: wheel stops and painted lines
  const n = Math.floor((x1 - x0) / 2.8);
  for (let i = 0; i <= n; i++) flat.add("white", box3(x0 + i * 2.8 - 0.05, x0 + i * 2.8 + 0.05, g + 0.02, g + 0.035, z0 + 0.3, z0 + 5.6));
  for (let i = 0; i < n; i++) p.add("concrete", box3(x0 + i * 2.8 + 0.5, x0 + i * 2.8 + 2.3, g, g + 0.13, z0 + 0.7, z0 + 0.86));
  for (const [x, z, aim] of [[x0 - 0.8, z1 + 0.8, -1], [x1 + 0.6, z1 + 0.8, -1], [x1 + 0.6, z0 + 0.5, 1]] as const) lampPost(p, x, z, g, aim);
}

function buildGatehouse(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, rise } = gatehouse;
  const g = levelAt(gatehouse), y = g + 0.14;
  flat.add("concrete", slabM(x0 - 0.5, x1 + 0.5, g - 0.3, y, z0 - 0.5, z1 + 0.5));
  building(p, x0, x1, z0, z1, y, eave, rise);
  windowIn(p, "x-", x0, (z0 + z1) / 2, y + 0.95, y + 2.2, 1.6);
  windowIn(p, "z+", z1, (x0 + x1) / 2, y + 0.95, y + 2.2, 1.2);
  p.add("galvDark", box3(x1, x1 + 0.05, y, y + 2.1, z0 + 1.6, z0 + 2.6)); // the door
  // the barrier by the road, raised: its post, and the arm in red and white
  const bx = x0 - 1.1, bz = (z0 + z1) / 2, by = groundAt(bx, bz);
  p.add("yellow", box3(bx - 0.18, bx + 0.18, by, by + 1.05, bz - 0.18, bz + 0.18));
  const foot = V(bx, by + 1.0, bz), dir = V(-0.16, 0.99, 0).normalize();
  for (let k = 0; k < 6; k++) p.add(k % 2 ? "white" : "red", tube(foot.clone().addScaledVector(dir, k * 0.9), foot.clone().addScaledVector(dir, (k + 1) * 0.9), 0.04, 8));
}

function buildFlagpole(p: SP, flat: SP) {
  const g = groundAt(flag.x, flag.z);
  flat.add("concrete", slabM(flag.x - 0.7, flag.x + 0.7, g - 0.2, g + 0.12, flag.z - 0.7, flag.z + 0.7));
  p.add("galv", vcyl(flag.x, flag.z, g, g + 10, 0.075, 10, 0.04));
  p.add("galvDark", new THREE.SphereGeometry(0.08, 10, 8).translate(flag.x, g + 10.05, flag.z));
}

function buildHouse(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, rise } = house;
  const g = levelAt(house), y = g + 0.3, cx = (x0 + x1) / 2;
  flat.add("concrete", slabM(x0 - 0.4, x1 + 0.4, g - 0.3, y, z0 - 0.4, z1 + 3.4));
  building(p, x0, x1, z0, z1, y, eave, rise);
  for (const x of [x0 + 2.6, x0 + 5.8, x1 - 5.8, x1 - 2.6]) windowIn(p, "z+", z1, x, y + 0.95, y + 2.5, 0.8);
  for (const x of [x0 + 4, x1 - 4]) windowIn(p, "z-", z0, x, y + 1.1, y + 2.4, 0.7);
  for (const z of [z0 + 3.5, z1 - 3.5]) {
    windowIn(p, "x-", x0, z, y + 0.95, y + 2.5, 0.8);
    windowIn(p, "x+", x1, z, y + 0.95, y + 2.5, 0.8);
  }
  p.add("wood", box3(cx - 0.6, cx + 0.6, y, y + 2.3, z1, z1 + 0.05)); // the front door
  // the porch: a roof on four white posts
  p.add("roof", box3(cx - 6, cx + 6, y + 2.95, y + 3.03, z1, z1 + 3.2));
  for (const x of [cx - 5.7, cx - 1.9, cx + 1.9, cx + 5.7]) p.add("white", vcyl(x, z1 + 3, y, y + 2.95, 0.08, 10));
  // the pool in front of it: a stone rim round still water
  const py = levelAt(pool), rim = 0.45;
  flat.add("concrete", slabM(pool.x0 - rim, pool.x1 + rim, py - 0.2, py + 0.3, pool.z0 - rim, pool.z0));
  flat.add("concrete", slabM(pool.x0 - rim, pool.x1 + rim, py - 0.2, py + 0.3, pool.z1, pool.z1 + rim));
  flat.add("concrete", slabM(pool.x0 - rim, pool.x0, py - 0.2, py + 0.3, pool.z0, pool.z1));
  flat.add("concrete", slabM(pool.x1, pool.x1 + rim, py - 0.2, py + 0.3, pool.z0, pool.z1));
  flat.add("water", box3(pool.x0, pool.x1, py - 0.1, py + 0.2, pool.z0, pool.z1));
  // the paved path from the garden's opening round the pool to the porch
  const gg = levelAt(garden), gz = garden.gate;
  flat.add("concrete", slabM(garden.x0 - 0.5, x0 - 3, gg - 0.15, gg + 0.05, gz - 1.2, gz + 1.2));
  flat.add("concrete", slabM(x0 - 4.2, x0 - 1.8, gg - 0.15, gg + 0.05, z1 + 2.8, gz + 1.2));
  flat.add("concrete", slabM(x0 - 1.8, x0 + 4, gg - 0.15, gg + 0.05, z1 + 2.8, z1 + 5));
}

/** The farm's flag: its teal, its name. It streams downwind, waving in the vertex shader. */
function Flag() {
  const { geo, mat } = useMemo(() => {
    const tex = paintedTexture(480, 300, (c) => {
      const g = c.getContext("2d")!;
      g.fillStyle = TEAL;
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#f2f1ec";
      g.fillRect(0, c.height - 26, c.width, 10);
      g.fillRect(0, 16, c.width, 10);
      g.textAlign = "center";
      g.direction = "rtl";
      g.font = "bold 92px Vazirmatn, Tahoma, sans-serif";
      g.fillText("ساناو", c.width / 2, 150);
      g.direction = "ltr";
      g.font = "600 46px Inter, sans-serif";
      g.fillText(FARM_NAME.en.split(" ")[0], c.width / 2, 222);
    });
    const geo = new THREE.PlaneGeometry(2.4, 1.5, 18, 8).translate(1.2, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind.uniforms.uTime;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(vec3(-(position.x / 2.4) * 0.56 * cos(position.x * 2.8 - uTime * 3.6), 0.0, 1.0));")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float fly = position.x / 2.4;
          transformed.z += fly * (0.2 * sin(position.x * 2.8 - uTime * 3.6) + 0.07 * sin(position.x * 6.0 + position.y * 2.2 - uTime * 6.1));
          transformed.y -= fly * fly * 0.16;`,
        );
    };
    return { geo, mat };
  }, []);
  const g = groundAt(flag.x, flag.z);
  return <mesh geometry={geo} material={mat} position={[flag.x + 0.05, g + 9.1, flag.z]} rotation-y={-Math.atan2(WIND_DIR[1], WIND_DIR[0])} />;
}

/** Who is here: the manager under the canopy, the guard at the barrier, the gardener at work. */
const FOLK: { at: Pt; f: number; pose: Pose; look: Look }[] = [
  { at: [(office.x0 + office.x1) / 2 + 3.1, office.z1 + 3.3], f: Math.PI / 2 + 0.5, pose: "tablet", look: STAFF.manager },
  { at: [gatehouse.x0 - 0.9, gatehouse.z1 + 1.1], f: Math.PI * 0.75, pose: "cross", look: STAFF.guard },
  { at: [garden.x1 - 16, garden.z0 + 24], f: 2.4, pose: "down", look: STAFF.hand },
];

function build() {
  const p = new Parts<SiteFinish>(), flat = new Parts<SiteFinish>();
  buildOffice(p, flat);
  buildCarPark(p, flat);
  buildGatehouse(p, flat);
  buildFlagpole(p, flat);
  buildHouse(p, flat);
  const cx = (office.x0 + office.x1) / 2;
  const boards = [
    signBoard(p, cx - 6.2, office.z1 + 3.2, Math.PI / 2, { fa: "دفتر مرکزی مزرعه", en: "FARM HEADQUARTERS", faLines: ["مدیریت مزرعه · پذیرش"], enLines: ["Farm management · Reception"] }),
    signBoard(p, gatehouse.x0 - 1.2, gatehouse.z1 + 3.4, Math.PI / 2, { fa: "نگهبانی", en: "GATEHOUSE", faLines: ["مراجعان لطفاً توقف کنند"], enLines: ["Visitors please stop here"] }, 1.8, 1.35, 0.7),
  ];
  return { parts: p.build(), flat: flat.build(), boards };
}

export function HQ() {
  const { parts, flat, boards } = useMemo(build, []);
  const sm = siteMaterials();
  const hedge = useMemo(() => {
    const { x0, x1, z0, z1, gate } = garden;
    const loop: Pt[] = [[x0, gate], [x0, z1], [x1, z1], [x1, z0], [x0, z0], [x0, gate]];
    return hedgeGeometry(loop, 1.35, 0.85, [[[x0, gate], 5]], 17);
  }, []);
  const cars = useMemo(() => {
    const sd = buildSedan(), crew = buildPickup("crew");
    const bay = (i: number) => parking.x0 + 2.8 * (i + 0.5);
    const north = -Math.PI / 2;
    const car = (i: number, paint: string) => ({ parts: sd.parts, wheel: sd.wheel, wheels: sedan, x: bay(i), z: parking.z0 + 3.25, heading: north, paint, rim: "steel" as const });
    return carPark([
      car(1, "#c4c8cb"),
      car(2, "#2b3a4d"),
      { parts: crew.parts, wheel: crew.wheel, wheels: pickup, x: bay(4), z: parking.z0 + 3.75, heading: north },
      car(7, "#ecebe6"),
    ]);
  }, []);
  const folk = useMemo(() => FOLK.map((c) => figureGeometry(c.pose, c.look)), []);
  const pm = peopleMaterial();
  useEffect(() => refreshShadows(), []);
  return (
    <group name="estate-hq">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {[...flat].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
      ))}
      <mesh geometry={hedge} material={hedgeMaterial()} castShadow receiveShadow />
      {cars.map(({ geo, mat }, i) => (
        <mesh key={i} geometry={geo} material={mat} castShadow receiveShadow />
      ))}
      <Flag />
      <Near rect={{ ...hq.pad, z0: hq.officePad.z0 }} r={140}>
        {boards.map((b, i) => (
          <mesh key={i} geometry={b.geo}>
            <meshStandardMaterial map={b.tex} roughness={0.6} />
          </mesh>
        ))}
        {FOLK.map((c, i) => (
          <group key={i} position={[c.at[0], groundAt(c.at[0], c.at[1]), c.at[1]]} rotation={[0, -c.f, 0]}>
            <Blob x={0.03} len={0.75} wid={0.65} opacity={0.6} />
            <mesh geometry={folk[i].body} material={pm} castShadow />
            <mesh geometry={folk[i].head} material={pm} position={[0, NECK, 0]} castShadow />
          </group>
        ))}
      </Near>
    </group>
  );
}
