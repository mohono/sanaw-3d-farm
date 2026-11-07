import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, plain, tube, V } from "../kit/geo";
import { Near } from "../kit/scene";
import { siteMaterials } from "../kit/site";
import { rng } from "../land/Wheat";
import { house, rowZ, spanX } from "./layout";

// Greenhouse B is the farm's nursery: it raises the seedlings that go out to Greenhouse A and the
// fields. Instead of a high-wire crop it has rolling benches, waist high, three to a span, carrying
// trays of young plants; under each bench a pair of hot-water pipes warms the roots (the bench
// heating), and over them the mist lines keep the air moist for cuttings and germination. Drawn in
// the first greenhouse's coordinates and placed by the second's mirroring frame (Blocks.tsx).

const Y = house.y;
const BENCH_W = 1.75, BENCH_Y = 0.82;
/** The benches' x centres: three to a span, with an aisle at each gutter post. */
export const benchX = (() => {
  const out: number[] = [];
  for (let s = 0; s < house.spans; s++) for (const f of [0.2, 0.5, 0.8]) out.push(spanX(s) + house.span * f);
  return out;
})();
/** Benches run the house's length, stopping short of the pad wall and the cross aisle; each is a run of 2.4 m sections. */
const Z0 = rowZ.z0 + 0.6, Z1 = rowZ.z1 - 0.8, SECTION = 2.4;

/** The seedlings' tile: rows of young plants in their cells, seen from above. */
function traysTexture() {
  const S = 256, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#23262a";
  g.fillRect(0, 0, S, S);
  const r = rng(77), cells = 16, d = S / cells;
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const x = (i + 0.5) * d, y = (j + 0.5) * d;
      g.fillStyle = "#3b3226";
      g.fillRect(x - d * 0.4, y - d * 0.4, d * 0.8, d * 0.8);
      // a seedling: a few leaves, a little different each
      if (r() < 0.06) continue;
      const hue = 92 + r() * 22, l = 30 + r() * 14;
      for (let k = 0; k < 4; k++) {
        g.fillStyle = `hsl(${hue},${48 + r() * 12}%,${l + r() * 8}%)`;
        g.beginPath();
        g.ellipse(x + (r() - 0.5) * d * 0.4, y + (r() - 0.5) * d * 0.4, d * (0.18 + r() * 0.16), d * (0.1 + r() * 0.08), r() * 3.1, 0, Math.PI * 2);
        g.fill();
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function build() {
  const frame: THREE.BufferGeometry[] = [], pipes: THREE.BufferGeometry[] = [], trays: THREE.BufferGeometry[] = [];
  for (const x of benchX) {
    // the top: one long tray bed, its texture repeating every 0.6 m
    const top = new THREE.PlaneGeometry(BENCH_W - 0.08, Z1 - Z0).rotateX(-Math.PI / 2).translate(x, Y + BENCH_Y + 0.07, (Z0 + Z1) / 2);
    const uv = top.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((BENCH_W - 0.08) / 0.6), uv.getY(i) * ((Z1 - Z0) / 0.6));
    trays.push(top);
    // the bench's rim, its legs and cross-members every section
    frame.push(plain(box3(x - BENCH_W / 2, x - BENCH_W / 2 + 0.04, Y + BENCH_Y - 0.02, Y + BENCH_Y + 0.1, Z0, Z1)), plain(box3(x + BENCH_W / 2 - 0.04, x + BENCH_W / 2, Y + BENCH_Y - 0.02, Y + BENCH_Y + 0.1, Z0, Z1)));
    for (let z = Z0; z <= Z1 + 0.01; z += SECTION) {
      frame.push(plain(box3(x - BENCH_W / 2, x + BENCH_W / 2, Y + BENCH_Y - 0.06, Y + BENCH_Y, z - 0.02, z + 0.02)));
      for (const dx of [-0.6, 0.6]) frame.push(plain(box3(x + dx - 0.025, x + dx + 0.025, Y, Y + BENCH_Y - 0.06, z - 0.025, z + 0.025)));
    }
    // the bench heating: a pair of hot-water pipes under it
    for (const dx of [-0.35, 0.35]) pipes.push(plain(tube(V(x + dx, Y + 0.32, Z0), V(x + dx, Y + 0.32, Z1), 0.025, 6)));
  }
  return { frame: mergeGeometries(frame), pipes: mergeGeometries(pipes), trays: mergeGeometries(trays) };
}

export function Nursery() {
  const geo = useMemo(build, []);
  const sm = siteMaterials();
  const mats = useMemo(
    () => ({
      trays: new THREE.MeshStandardMaterial({ map: traysTexture(), roughness: 0.85 }),
      pipe: new THREE.MeshStandardMaterial({ color: "#b8733a", metalness: 0.6, roughness: 0.4 }),
    }),
    [],
  );
  return (
    <group name="gh-nursery">
      <Near rect={house} r={260}>
        <mesh geometry={geo.trays} material={mats.trays} receiveShadow />
        <mesh geometry={geo.frame} material={sm.galv} castShadow />
      </Near>
      <Near rect={house} r={90}>
        <mesh geometry={geo.pipes} material={mats.pipe} />
      </Near>
    </group>
  );
}
