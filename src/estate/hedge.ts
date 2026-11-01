import { REAL } from "../real/flag";
import * as THREE from "three";
import { rng } from "../land/Wheat";
import { groundAt } from "../land/terrain";
import type { Pt } from "./layout";

// A clipped hedge: a rounded, slightly battered cross-section swept along a line, a little
// irregular from one clipping to the next, its leaves painted into one tiling texture. Used for
// the estate's boundary and, lower, round the house's garden.

/** Half the cross-section (half-width, height), from the ground up the side to the crown, for a 1 × 1 hedge. */
const PROFILE: [number, number][] = [
  [0.47, -0.12],
  [0.5, 0.15],
  [0.51, 0.5],
  [0.49, 0.78],
  [0.42, 0.93],
  [0.25, 0.995],
  [0, 1.01],
];

/** Points every `step` metres along a polyline, broken into runs at the gaps (centre, width). */
function runsAlong(line: Pt[], step: number, gaps: [Pt, number][]) {
  const runs: { x: number; z: number; tx: number; tz: number; s: number }[][] = [[]];
  let s = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      if (gaps.some(([g, w]) => Math.hypot(x - g[0], z - g[1]) < w / 2)) {
        if (runs[runs.length - 1].length) runs.push([]);
        continue;
      }
      runs[runs.length - 1].push({ x, z, tx: (bx - ax) / len, tz: (bz - az) / len, s: s + (len * k) / n });
    }
    s += len;
  }
  return runs.filter((r) => r.length > 1);
}

/** The hedge's geometry along `line`, `height` tall and `width` thick, open at the gaps. */
export function hedgeGeometry(line: Pt[], height: number, width: number, gaps: [Pt, number][] = [], seed = 5) {
  const r = rng(seed);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  // the full section, left foot over the crown to the right foot, and its arc length (for v)
  const section = [...PROFILE.map(([w, h]) => [-w, h] as [number, number]), ...PROFILE.slice(0, -1).reverse()];
  const arc = [0];
  for (let j = 1; j < section.length; j++) arc.push(arc[j - 1] + Math.hypot((section[j][0] - section[j - 1][0]) * width, (section[j][1] - section[j - 1][1]) * height));
  const N = section.length;
  for (const run of runsAlong(line, 1.2, gaps)) {
    const base = pos.length / 3;
    // clipping is never perfect: the width and the height wander a little, the crown more
    let dw = 0, dh = 0;
    run.forEach((q, i) => {
      dw = dw * 0.7 + (r() - 0.5) * 0.06;
      dh = dh * 0.7 + (r() - 0.5) * 0.08;
      // the section stands across the line (at a corner, across the bisector of the two directions)
      const prev = run[Math.max(0, i - 1)], next = run[Math.min(run.length - 1, i + 1)];
      let ax = next.x - prev.x, az = next.z - prev.z;
      const l = Math.hypot(ax, az) || 1;
      ax /= l;
      az /= l;
      const nx = -az, nz = ax;
      const g = groundAt(q.x, q.z);
      const shade = 0.88 + r() * 0.16;
      section.forEach(([w, h], j) => {
        const ww = w * width * (1 + dw), hh = h * height * (1 + dh * (h > 0.85 ? 1.6 : 1));
        pos.push(q.x + nx * ww, g + hh, q.z + nz * ww);
        uv.push(q.s / 1.6, arc[j] / 1.6);
        // darker low down, where the light doesn't reach into the leaves
        const k = shade * (0.55 + 0.45 * Math.min(1, Math.max(0, h) / 0.8));
        col.push(k, k, k);
      });
      if (i < run.length - 1)
        for (let j = 0; j < N - 1; j++) {
          const a = base + i * N + j, b = a + N;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
    });
    // close both ends with a fan over the section
    for (const [i, flip] of [[0, true], [run.length - 1, false]] as const) {
      const c = base + i * N;
      for (let j = 1; j < N - 1; j++) (flip ? idx.push(c, c + j + 1, c + j) : idx.push(c, c + j, c + j + 1));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Small clipped leaves, densely packed (privet), tiling; one repeat is 1.6 m. */
function leafTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f3317";
  g.fillRect(0, 0, S, S);
  const r = rng(91);
  for (let i = 0; i < 3800; i++) {
    const x = r() * S, y = r() * S, len = 3 + r() * 4, a = r() * Math.PI;
    const l = 0.55 + r() * 0.6;
    g.fillStyle = `rgb(${Math.round(64 * l)},${Math.round(98 * l)},${Math.round(40 * l)})`;
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        g.beginPath();
        g.ellipse(x + dx, y + dy, len, len * 0.5, a, 0, Math.PI * 2);
        g.fill();
      }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

let mat: THREE.MeshStandardMaterial | null = null;
/** The hedges' one material. */
export function hedgeMaterial() {
  return (mat ??= new THREE.MeshStandardMaterial({ map: leafTexture(), vertexColors: true, roughness: 0.92, color: REAL ? new THREE.Color(1.55, 1.5, 1.05) : "#d8e0c4" }));
}
