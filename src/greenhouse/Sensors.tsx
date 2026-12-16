import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, plain, tube, V } from "../kit/geo";
import { gh } from "./climate";
import { Lamps, Near, pivoted, rotPatch, type Lamp } from "../kit/scene";
import { gutterY, house, rows, rowZ, spanX } from "./layout";

// Aspirated probes measure air inside the canopy. PAR, CO₂, root-zone and
// drainage sensors share the section's solar cabinet. The weather station
// reports outdoor conditions through its own AccessPoint.

const { y: Y, z0, z1 } = house;

/** Where the boxes hang: three per compartment, along the middle of a span. */
const BOXES: { x: number; z: number; comp: number }[] = [];
for (const [comp, spans] of [[0, [1, 4, 6]], [1, [9, 11, 14]]] as const)
  spans.forEach((s, i) => BOXES.push({ x: spanX(s) + house.span * 0.42, z: z0 + (z1 - z0) * (0.28 + i * 0.22), comp }));
const BOX_Y = Y + 2.7;

function fixedParts() {
  const white: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], galv: THREE.BufferGeometry[] = [];
  for (const b of BOXES) {
    // the box: a white double-walled tube with its motor housing and the hanger up to the truss
    white.push(plain(box3(b.x - 0.1, b.x + 0.1, BOX_Y - 0.11, BOX_Y + 0.11, b.z - 0.27, b.z + 0.27)));
    dark.push(plain(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12).rotateX(Math.PI / 2).translate(b.x, BOX_Y, b.z + 0.285)));
    galv.push(plain(tube(V(b.x, BOX_Y + 0.11, b.z), V(b.x, Y + house.gutter - 0.3, b.z), 0.006, 4)));
    dark.push(plain(tube(V(b.x + 0.05, BOX_Y + 0.11, b.z + 0.1), V(b.x + 0.05, Y + house.gutter - 0.3, b.z + 0.1), 0.006, 4)));
    // the PAR sensor above the crop, on its own arm
    galv.push(plain(tube(V(b.x, Y + 4.7, b.z), V(b.x + 0.4, Y + 4.7, b.z), 0.008, 4)));
    white.push(plain(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10).translate(b.x + 0.42, Y + 4.72, b.z)));
    // CO2 sensor box below the climate box
    white.push(plain(box3(b.x - 0.06, b.x + 0.06, BOX_Y - 0.5, BOX_Y - 0.3, b.z - 0.03, b.z + 0.03)));
    galv.push(plain(tube(V(b.x, BOX_Y - 0.3, b.z), V(b.x, BOX_Y - 0.11, b.z), 0.006, 4)));
  }
  // the reference row in each compartment: a drain tray on a load cell, slab probes
  for (const comp of [0, 1]) {
    const r = rows.filter((q) => q.comp === comp)[comp ? 16 : 16];
    const z = (rowZ.z0 + rowZ.z1) / 2 + 12;
    const gy = Y + gutterY;
    galv.push(plain(box3(r.x - 0.2, r.x + 0.2, gy - 0.36, gy - 0.28, z - 0.5, z + 0.5)));
    dark.push(plain(box3(r.x - 0.1, r.x + 0.1, gy - 0.62, gy - 0.36, z - 0.1, z + 0.1)));
    white.push(plain(box3(r.x - 0.32, r.x - 0.12, gy - 0.2, gy + 0.1, z - 0.1, z + 0.1)));
    for (const k of [-0.6, 0, 0.6]) {
      dark.push(plain(tube(V(r.x + 0.03, gy + 0.1, z + k), V(r.x + 0.03, gy + 0.2, z + k), 0.004, 4)));
      galv.push(plain(tube(V(r.x + 0.03, gy + 0.2, z + k), V(r.x + 0.12, gy + 0.32, z + k), 0.008, 4)));
    }
  }
  return { white: mergeGeometries(white), dark: mergeGeometries(dark), galv: mergeGeometries(galv) };
}

export function SensorField() {
  const parts = useMemo(fixedParts, []);
  const mats = useMemo(
    () => ({
      white: new THREE.MeshStandardMaterial({ color: "#efefe9", roughness: 0.55 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1b1d1f", roughness: 0.55 }),
      galv: new THREE.MeshStandardMaterial({ color: "#a7adb0", metalness: 0.6, roughness: 0.4 }),
      fan: rotPatch(new THREE.MeshStandardMaterial({ color: "#d9dcdc", roughness: 0.5 }), "z", gh.spin, "aspirator"),
    }),
    [],
  );
  const fanGeo = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (const b of BOXES) for (const a of [0, 1.57]) out.push(pivoted(new THREE.BoxGeometry(0.13, 0.024, 0.004).rotateZ(a).translate(b.x, BOX_Y, b.z + 0.303), b.x, BOX_Y, b.z + 0.303, 2));
    return mergeGeometries(out);
  }, []);
  const lamps = useMemo<Lamp[]>(() => BOXES.map((b) => ({ at: [b.x + 0.102, BOX_Y + 0.06, b.z + 0.2] as [number, number, number], color: "#3dff7a", on: () => Math.sin(gh.t * 1.3 + b.x) > -0.85, size: 0.012 })), []);
  return (
    <Near rect={{ x0: house.x0, x1: house.x1, z0, z1 }} r={50}>
      <mesh geometry={parts.white} material={mats.white} />
      <mesh geometry={parts.dark} material={mats.dark} />
      <mesh geometry={parts.galv} material={mats.galv} />
      <mesh geometry={fanGeo} material={mats.fan} frustumCulled={false} />
      <Lamps list={lamps} />
    </Near>
  );
}
