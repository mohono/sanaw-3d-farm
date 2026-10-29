import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { farmstead, village } from "./layout";
import { elevator } from "./world";
import { groundAt } from "./terrain";
import { rng } from "./Wheat";

// The neighbours, seen across the fields beyond the shelter belt: a working farmstead
// (barn, machine shed, farmhouse, grain bins with their elevator leg) and, farther off on
// the horizon, a small village of pitched roofs around a water tower. Everything is plain
// boxes, gables and cylinders in one coloured mesh; at this distance the haze does the rest.
// Out west by the railway stands the country grain elevator.

type Piece = { geo: THREE.BufferGeometry; color: string };

/** Paint every vertex of a geometry one colour (and drop what the merged mesh doesn't use). */
function tint(geo: THREE.BufferGeometry, color: string) {
  const g = (geo.index ? geo.toNonIndexed() : geo).deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** Lowest ground under a footprint, so buildings on a slope get a plinth instead of floating. */
function baseOf(x: number, z: number, w: number, d: number) {
  return Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => groundAt(x + (sx * w) / 2, z + (sz * d) / 2)))) - 0.4;
}

/** A gable-roofed building: walls w × d × h, ridge along x, roof rising `pitch` above the eaves. */
function building(x: number, z: number, rot: number, w: number, d: number, h: number, pitch: number, wall: string, roof: string): Piece[] {
  const y = baseOf(x, z, Math.max(w, d), Math.max(w, d));
  const up = h + (groundAt(x, z) - y);
  const walls = new THREE.BoxGeometry(w, up, d).translate(0, up / 2, 0);
  // the roof: a triangular prism with a small overhang
  const o = 0.5;
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - o, 0), new THREE.Vector2(d / 2 + o, 0), new THREE.Vector2(0, pitch)]);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: w + o * 2, bevelEnabled: false }).translate(0, 0, -w / 2 - o).rotateY(Math.PI / 2).translate(0, up, 0);
  const place = (g: THREE.BufferGeometry) => g.rotateY(rot).translate(x, y, z);
  return [
    { geo: place(walls), color: wall },
    { geo: place(roofGeo), color: roof },
  ];
}

/** A corrugated grain bin: cylinder with a shallow cone roof. */
function bin(x: number, z: number, r: number, h: number): Piece[] {
  const y = baseOf(x, z, r * 2, r * 2);
  const up = h + (groundAt(x, z) - y);
  return [
    { geo: new THREE.CylinderGeometry(r, r, up, 28).translate(x, y + up / 2, z), color: "#b9bdbf" },
    { geo: new THREE.ConeGeometry(r * 1.03, r * 0.55, 28).translate(x, y + up + r * 0.27, z), color: "#a8acae" },
  ];
}

function farmsteadPieces(): Piece[] {
  const { x, z, rot } = farmstead;
  const at = (dx: number, dz: number) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    return [x + dx * c + dz * s, z - dx * s + dz * c] as const;
  };
  const out: Piece[] = [];
  const put = (dx: number, dz: number, ...args: [number, number, number, number, string, string]) => {
    const [px, pz] = at(dx, dz);
    out.push(...building(px, pz, rot, ...args));
  };
  put(0, 0, 38, 18, 6.5, 5, "#9c9486", "#4d5357"); // barn
  put(-6, 26, 26, 14, 5.5, 3.5, "#b3ab9b", "#5e6367"); // machine shed
  put(46, 28, 12, 9, 5.8, 3.8, "#e0d9cb", "#9a4a33"); // farmhouse
  put(44, 6, 6, 5, 2.6, 1.4, "#c9c1b2", "#6b4a3a"); // garage
  // three grain bins and the elevator leg that fills them
  for (const [dx, dz, r, h] of [[-34, -6, 4.6, 12], [-34, 6, 4.6, 12], [-46, 0, 5.2, 14]] as const) {
    const [px, pz] = at(dx, dz);
    out.push(...bin(px, pz, r, h));
  }
  const [lx, lz] = at(-40, -14);
  const ly = groundAt(lx, lz);
  out.push({ geo: new THREE.BoxGeometry(1.2, 26, 1.2).translate(lx, ly + 13, lz), color: "#9fa3a5" });
  for (const [dx, dz] of [[-34, -6], [-34, 6], [-46, 0]] as const) {
    const [px, pz] = at(dx, dz);
    const from = new THREE.Vector3(lx, ly + 25, lz), to = new THREE.Vector3(px, groundAt(px, pz) + 15, pz);
    const len = from.distanceTo(to);
    const spout = new THREE.CylinderGeometry(0.2, 0.2, len, 6);
    spout.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    out.push({ geo: spout.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), color: "#8d9193" });
  }
  return out;
}

function villagePieces(): Piece[] {
  const r = rng(303);
  const out: Piece[] = [];
  const walls = ["#e3dccd", "#d8cdb6", "#ebe6da", "#cfc3ad", "#e0d3bf"];
  const roofs = ["#9a4630", "#8a3f2c", "#a65a3c", "#6e3b2e", "#5d5f61"];
  const { lane } = village;
  // houses along both sides of the lane, set back a little, facing it
  for (let i = 0; i < lane.length - 1; i++) {
    const [ax, az] = lane[i], [bx, bz] = lane[i + 1];
    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
    for (let d = 8; d < len - 8; d += 16 + r() * 14)
      for (const side of [-1, 1]) {
        if (r() < 0.22) continue;
        const back = 10 + r() * 8;
        const x = ax + tx * d - tz * side * back, z = az + tz * d + tx * side * back;
        const big = r() < 0.15;
        const w = big ? 18 + r() * 8 : 9 + r() * 4, dd = big ? 11 + r() * 3 : 7.5 + r() * 2.5;
        out.push(...building(x, z, Math.atan2(-tz, tx) + (r() - 0.5) * 0.12, w, dd, big ? 6 : 5 + r() * 2.5, dd * 0.42, walls[Math.floor(r() * walls.length)], roofs[Math.floor(r() * roofs.length)]));
      }
  }
  // the water tower: a slim column carrying a tank with a coned bottom
  const [wx, wz] = village.tower;
  const wy = groundAt(wx, wz);
  out.push({ geo: new THREE.CylinderGeometry(1.8, 2.4, 26, 18).translate(wx, wy + 13, wz), color: "#cfccc4" });
  out.push({ geo: new THREE.ConeGeometry(7, 5, 24).rotateX(Math.PI).translate(wx, wy + 28.5, wz), color: "#c6c3bb" });
  out.push({ geo: new THREE.CylinderGeometry(7, 7, 7, 24).translate(wx, wy + 34.5, wz), color: "#dcd9d1" });
  out.push({ geo: new THREE.ConeGeometry(7.2, 2.2, 24).translate(wx, wy + 39.1, wz), color: "#8f8c86" });
  return out;
}

/** The grain elevator on the railway siding: two rows of concrete silos, the tall headhouse with its spout over the siding, an office and two steel bins. */
function elevatorPieces(): Piece[] {
  const { x, z } = elevator;
  const out: Piece[] = [];
  const y0 = baseOf(x - 12, z + 5, 30, 70);
  for (const dx of [-17.5, -9])
    for (let k = 0; k < 5; k++) {
      const cz = z - 22 + k * 8.6;
      out.push({ geo: new THREE.CylinderGeometry(4.3, 4.3, 32 + groundAt(x + dx, cz) - y0, 24).translate(x + dx, (y0 + 32 + groundAt(x + dx, cz)) / 2, cz), color: "#cbc6bb" });
    }
  out.push({ geo: new THREE.BoxGeometry(19, 3.5, 44).translate(x - 13.2, y0 + 33.7, z - 4.8), color: "#bdb8ad" }); // gallery over the silos
  out.push({ geo: new THREE.BoxGeometry(11, 50, 11).translate(x - 13, y0 + 25, z + 25), color: "#c4bfb4" }); // headhouse
  out.push({ geo: new THREE.BoxGeometry(12, 2, 12).translate(x - 13, y0 + 51, z + 25), color: "#8c8a85" });
  // the loading spout, from high on the headhouse down over a hopper wagon on the siding
  const from = new THREE.Vector3(x - 18.5, y0 + 44, z + 25), to = new THREE.Vector3(x - 43, y0 + 7.5, z + 25);
  const spout = new THREE.CylinderGeometry(0.35, 0.35, from.distanceTo(to), 8);
  spout.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  out.push({ geo: spout.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), color: "#77746e" });
  out.push(...building(x + 20, z + 40, 0.05, 12, 8, 3.4, 2.6, "#d9d2c4", "#6c6f70")); // office and scale house
  out.push(...bin(x + 18, z - 10, 6, 13), ...bin(x + 18, z + 8, 6, 13));
  return out;
}

export function Settlements() {
  const geometry = useMemo(() => mergeGeometries([...farmsteadPieces(), ...villagePieces(), ...elevatorPieces()].map(({ geo, color }) => tint(geo, color))), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), []);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
}
