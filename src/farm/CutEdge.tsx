import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { passWidth, passX0, passZ0, passZ1 } from "./layout";
import { cutFront, harvest, passX1 } from "./harvest";
import { groundAt } from "../land/terrain";
import { CARD_TALL, tuftGeometry, wheatMaterial } from "../land/Wheat";

// The wall of stalks where the combine stops and the standing wheat begins. Inside the field
// the crop is a shaded surface; at the cut edge it has to stand up as a wall, or the harvest
// looks painted on. Tufts are laid along every edge of the block still standing (and along the
// far side of the pass being cut) whenever the combine starts a new pass; the shared harvest
// mask hides any that the header has already taken. A short strip rides just ahead of the header.

const DEPTH = 2.2;
const SPACING = 0.5;
const MAX = 9000;
const STRIP = 200;

/** A fixed jitter from the world position, so re-laying the wall never makes a tuft jump. */
const hash = (x: number, z: number, k: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

type Line = { x: number; z: number; /** along */ ax: number; az: number; len: number; /** into the standing crop */ nx: number; nz: number };

/** Tuft matrices for a band DEPTH deep on one side of each line; returns how many were written. */
function layBand(lines: Line[], out: Float32Array) {
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const MAX = out.length / 16;
  let n = 0;
  for (const l of lines)
    for (let d = 0; d < l.len && n < MAX; d += SPACING)
      for (let row = 0; row < 4 && n < MAX; row++) {
        const bx = l.x + l.ax * d, bz = l.z + l.az * d;
        const h0 = hash(bx, bz, row), h1 = hash(bx, bz, row + 9);
        const depth = (row + h0) * (DEPTH / 4);
        // thinner toward the back of the band, where the shaded surface takes over
        if (h1 < depth / (DEPTH * 1.6)) continue;
        const px = bx + l.nx * depth + l.ax * (h1 - 0.5) * SPACING, pz = bz + l.nz * depth + l.az * (h1 - 0.5) * SPACING;
        q.setFromAxisAngle(up, h0 * Math.PI);
        mx.compose(v.set(px, groundAt(px, pz) - 0.05, pz), q, s.set(1.25 + h1 * 0.5, (0.88 + h0 * 0.22) * CARD_TALL, 1.25 + h0 * 0.5));
        mx.toArray(out, n * 16);
        n++;
      }
  return n;
}

/** The edges of the wheat still standing after `passes` passes. */
function standingEdges(passes: number): Line[] {
  const bx = passX0 + passes * passWidth;
  if (bx >= passX1 - 0.1) return [];
  const w = passX1 - bx, dz = passZ1 - passZ0;
  return [
    { x: bx, z: passZ0, ax: 0, az: 1, len: dz, nx: 1, nz: 0 }, // west face, toward the passes already cut
    { x: bx + passWidth, z: passZ0, ax: 0, az: 1, len: dz, nx: 1, nz: 0 }, // beyond the pass being cut
    { x: bx, z: passZ0, ax: 1, az: 0, len: w, nx: 0, nz: 1 }, // back face, onto the headland
    { x: bx, z: passZ1, ax: 1, az: 0, len: w, nx: 0, nz: -1 }, // front face, onto last week's stubble
    { x: passX1, z: passZ0, ax: 0, az: 1, len: dz, nx: -1, nz: 0 }, // east face
  ];
}

export function CutEdge() {
  const geometry = useMemo(tuftGeometry, []);
  const material = useMemo(wheatMaterial, []);
  const wall = useRef<THREE.InstancedMesh>(null);
  const strip = useRef<THREE.InstancedMesh>(null);
  const laid = useRef(-1);
  const at = useRef({ x: NaN, z: NaN });

  useFrame(() => {
    const m = wall.current, st = strip.current;
    if (!m || !st) return;
    if (laid.current !== harvest.passes) {
      laid.current = harvest.passes;
      const n = layBand(standingEdges(harvest.passes), m.instanceMatrix.array as Float32Array);
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    // the strip just ahead of the header (the harvest mask works on each tuft's world position,
    // so it is re-laid where the header is rather than moved as a group)
    const front = cutFront();
    st.visible = harvest.passes < Math.round((passX1 - passX0) / passWidth);
    if (st.visible && (front.x !== at.current.x || front.z !== at.current.z)) {
      at.current = { x: front.x, z: front.z };
      st.count = layBand([{ x: front.x - passWidth / 2, z: front.z + front.dir * 0.2, ax: 1, az: 0, len: passWidth, nx: 0, nz: front.dir }], st.instanceMatrix.array as Float32Array);
      st.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={wall} args={[geometry, material, MAX]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={strip} args={[geometry, material, STRIP]} receiveShadow frustumCulled={false} />
    </group>
  );
}
