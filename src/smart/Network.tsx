import { useFrame } from "@react-three/fiber";
import { demonstration } from "../story/now";
import { Solid, type Model, ink, ivory, steel } from "../showcase/model";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { Lamps, Near } from "../kit/scene";
import { siteMaterials } from "../kit/site";
import { vcyl } from "../kit/build";
import { V, box3, tube } from "../kit/geo";
import { headland, head } from "../orchard/layout";
import { groundAt } from "../land/terrain";
import { pivot, yardPlan, booster } from "../farm/layout";
import { cctv, maizeEdge, wheatMargin } from "./layout";
import { DeviceSet } from "./devices";
import { CabinetModel } from "./Cabinet";
import { cabinets } from "./topology";

function cctvPole(s: DeviceSet, x: number, z: number, looks: number[]) {
  const g = groundAt(x, z),
    top = g + 6;
  s.p.add("concrete", vcyl(x, z, g - 0.1, g + 0.12, 0.2, 10));
  s.p.add("galv", vcyl(x, z, g, top, 0.055, 8, 0.075));
  s.p.add("white", box3(x - 0.13, x + 0.13, g + 1.5, g + 1.9, z - 0.11, z + 0.1)); // its junction box
  for (const a of looks) {
    const dx = Math.cos(a),
      dz = Math.sin(a),
      ax = x + dx * 0.34,
      az = z + dz * 0.34,
      y = top - 0.25;
    const yaw = Math.atan2(dz, dx);
    s.p.add("galvDark", tube(V(x, y + 0.14, z), V(ax, y + 0.14, az), 0.02, 5));
    s.p.add(
      "white",
      new THREE.BoxGeometry(0.34, 0.12, 0.13)
        .rotateZ(-0.22)
        .rotateY(-yaw)
        .translate(ax + dx * 0.1, y, az + dz * 0.1),
    );
    s.p.add(
      "dark",
      new THREE.BoxGeometry(0.02, 0.09, 0.1)
        .rotateZ(-0.22)
        .rotateY(-yaw)
        .translate(ax + dx * 0.28, y - 0.04, az + dz * 0.28),
    );
  }
}

const SOIL_POSTS: [number, number, string, boolean][] = [
  [-138.55, -146.4, "1", false],
  [-166.55, -82.4, "2", false],
  [-229.25, -140.4, "3", false],
  [-124.25, -82.4, "4", false],
  [-229.25, 2.6, "5", true],
  [-124.25, 2.6, "6", true],
  [-229.25, 70.6, "7", true],
];
/** The canopy's air, at 1.5 m in the trees: under the net, in the open main block, and in the south block's low corner where cold air pools. */
const CANOPY_POSTS: [number, number, string, boolean][] = [
  [-232.75, -152.4, "canopyNet", false],
  [-141.75, -152.4, "canopy", false],
  [-250.25, headland.front - 11.9, "canopyLow", true],
];
function probes() {
  const s = new DeviceSet();
  const cable = (x: number, y: number, z: number, to: number, r = 0.008) =>
    s.p.add("dark", vcyl(x, z, Math.min(y, to), Math.max(y, to), r, 5));
  for (const c of cctv) cctvPole(s, c.x, c.z, c.looks);
  for (const [x, z] of [...SOIL_POSTS, wheatMargin.soilProbes, maizeEdge.soilProbes, [pivot.x - 24, pivot.z + 18]] as [
    number,
    number,
    ...unknown[],
  ][]) {
    for (let i = 0; i < (x < 0 ? 3 : 2); i++) s.soilProbe(x + i * 0.25, z, groundAt(x, z), 0.3 * (i + 1));
  }
  for (const [x, z] of [...CANOPY_POSTS, [103, -30], maizeEdge.soil, [183, 164]] as [number, number, ...unknown[]][]) {
    const g = groundAt(x, z);
    s.climateProbe(x, g + 1.8, z);
    cable(x, g + 1.59, z, g, 0.016);
  }
  for (const x of [-41.55, 36])
    for (const z of [36, -164]) {
      if (x !== -41.55 || z !== 36) s.climateProbe(x, 2.54, z);
      cable(x, 2.54, z, 6.51);
      if (z === 36) {
        s.co2Probe(x + 0.32, 2.51, z);
        cable(x + 0.32, 2.51, z, 6.51);
        s.climateProbe(x, 5.75, z);
        cable(x, 5.75, z, 6.51);
      }
      for (const distance of [25, z === 36 ? 54 : 114]) {
        const row = z + (z === 36 ? -distance : distance);
        s.climateProbe(x, 2.54, row);
        cable(x, 2.54, row, 6.51);
      }
      s.lightProbe(x + 0.55, 4.32, z);
      cable(x + 0.55, 4.32, z, 6.51);
    }
  const hy = groundAt(-107, head.filter.z) + 1.63;
  s.flowProbe(-107.4, hy, head.filter.z + 0.6, 0.06);
  s.pressureProbe(-106, hy + 0.06, head.filter.z + 0.6);
  s.flowProbe(60.2, 1.22, 59.2, 0.08);
  s.flowProbe(booster.x + 3.6, groundAt(booster.x, booster.z) + 1.85, booster.z + 1.2, 0.15);
  s.pressureProbe(booster.x + 2.6, groundAt(booster.x, booster.z) + 2, booster.z + 1.2);
  for (const x of [57.3, 59.85]) {
    s.pressureProbe(x + 0.24, 1.2, 59.2);
    cable(x + 0.24, 1.42, 59.2, 0.05);
  }
  for (const { x, z } of yardPlan.bins) {
    s.tankProbe(x, groundAt(x, z) + 13, z + 2);
    s.climateProbe(x, groundAt(x, z) + 13, z - 2);
  }
  s.climateProbe(-200.89, 2.15, 103);
  cable(-200.89, 2.15, 103, 3);
  s.tankProbe(-48, 2.7, 222);
  // Conduit across the fan wall and down the return to the cabinet.
  for (const x of [-41.55, 36])
    for (const [row, wall, cab] of [
      [-18, 39.75, 44],
      [-50, -168, -175],
    ]) {
      const at = x < 0 ? -41 : x;
      s.p.add(
        "dark",
        tube(V(x, 6.5, row), V(x, 6.5, wall), 0.019),
        tube(V(x, 6.5, wall), V(x, 0.055, wall), 0.019),
        tube(V(x, 0.055, wall), V(at, 0.055, cab + 0.19), 0.022),
      );
    }
  return { parts: s.p.build(), lamps: s.lamps };
}
// A section through the west shield exposes the sensor without moving the probe.
function shieldHalf(m: Model) {
  for (let k = 0; k < 6; k++)
    m.add(
      ivory,
      new THREE.CylinderGeometry(0.06, 0.07, 0.014, 32, 1, false, -Math.PI / 2, Math.PI).translate(
        0,
        0.07 - k * 0.028,
        0,
      ),
    );
}
function sensor(m: Model) {
  for (const x of [-0.045, 0.045]) {
    m.rod(steel, [x, -0.075, -0.02], [x, 0.083, -0.02], 0.0024);
  }
  m.box(ink, 0, -0.041, -0.02, 0.094, 0.008, 0.01);
  m.rod(ink, [0, 0.08, 0], [0, 0.12, 0], 0.068);
  m.rod(ink, [0, -0.11, 0], [0, -0.065, 0], 0.018);
  m.box("#066454", 0, -0.008, -0.012, 0.046, 0.09, 0.006);
  m.box(ivory, 0, 0.005, 0.001, 0.038, 0.06, 0.02);
  for (let j = 0; j < 7; j++)
    for (const x of [-0.009, 0.009]) m.box(ink, x, 0.025 - j * 0.006, 0.011, 0.014, 0.003, 0.001);
  for (let i = 0; i < 4; i++) m.box(steel, (i - 1.5) * 0.008, -0.033, 0, 0.002, 0.016, 0.002);
  for (const [i, c] of ["#e85430", ink, "#ffc349"].entries())
    m.rod(c, [(i - 1) * 0.01, -0.05, -0.012], [0, -0.074, 0], 0.002);
}
function WestProbe() {
  const cover = useRef<THREE.Group>(null!);
  useFrame(() => {
    cover.current.visible = !demonstration.shot?.cutaway;
  });
  return (
    <group name="west-dht22" position={[-41.55, 2.42, 36]}>
      <Solid build={sensor} />
      <group rotation-y={Math.PI}>
        <Solid build={shieldHalf} />
      </group>
      <group ref={cover}>
        <Solid build={shieldHalf} />
      </group>
    </group>
  );
}
function FieldWiring() {
  const { parts, lamps } = useMemo(probes, []);
  const mats = siteMaterials();
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={mats[k]} />
      ))}
      <Lamps list={lamps} />
    </>
  );
}
export function Network() {
  return (
    <group name="smart-network">
      <Near rect={{ x0: -259, x1: 400, z0: -195, z1: 320 }} r={90}>
        <FieldWiring />
        <WestProbe />
      </Near>
      {cabinets.map((c) => (
        <CabinetModel key={c.id} cab={c} />
      ))}
    </group>
  );
}
