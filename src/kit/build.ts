import * as THREE from "three";
import { beam, box3, Parts, tube, uvMeters, V, type Pt } from "./geo";
import { groundAt } from "../land/terrain";
import type { SiteFinish } from "./site";

// Building blocks for the estate's structures, in world coordinates: vertical cylinders and
// cones, steel lattice, ladders with safety cages, handrails, walkways, and simple pitched
// buildings with clad walls and ribbed roofs. Everything goes into a Parts<SiteFinish>.

export type SP = Parts<SiteFinish>;

/** A vertical cylinder (or cone, with r1 at the top) from y0 to y1 at (x, z). */
export function vcyl(x: number, z: number, y0: number, y1: number, r: number, sides = 24, r1 = r, open = false) {
  return new THREE.CylinderGeometry(r1, r, y1 - y0, sides, 1, open).translate(x, (y0 + y1) / 2, z);
}

/** A ring (flat annulus band) round a vertical axis: radius r, height h, at y. */
export function hoop(x: number, z: number, y: number, r: number, h: number, sides = 28) {
  return new THREE.CylinderGeometry(r, r, h, sides, 1, true).translate(x, y, z);
}

/** A box between two corners, with metre-scaled texture coordinates. */
export const slabM = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => uvMeters(box3(x0, x1, y0, y1, z0, z1));

/** A vertical ladder from a to b (b above a), its rungs across `across` (unit, horizontal), with a safety cage on the `out` side from `cageFrom` up. */
export function ladder(p: SP, a: THREE.Vector3, b: THREE.Vector3, across: THREE.Vector3, out: THREE.Vector3 | null, cageFrom = 2.4) {
  const w = 0.22;
  for (const s of [-1, 1]) p.add("galv", tube(a.clone().addScaledVector(across, s * w), b.clone().addScaledVector(across, s * w), 0.025, 6));
  const len = b.y - a.y;
  for (let y = 0.3; y < len; y += 0.3) {
    const c = a.clone().setY(a.y + y);
    p.add("galv", tube(c.clone().addScaledVector(across, -w), c.clone().addScaledVector(across, w), 0.014, 5));
  }
  if (!out) return;
  // the cage: hoops every 0.9 m and five vertical straps
  const centre = (y: number) => a.clone().setY(y).addScaledVector(out, 0.42);
  for (let y = a.y + cageFrom; y < b.y; y += 0.9) {
    const c = centre(y);
    const arc = new THREE.TorusGeometry(0.38, 0.012, 4, 12, Math.PI).rotateX(Math.PI / 2);
    arc.rotateY(Math.atan2(across.x, across.z) + Math.PI / 2);
    p.add("galv", arc.translate(c.x, c.y, c.z));
  }
  for (const k of [-1, -0.5, 0, 0.5, 1]) {
    const dir = out.clone().multiplyScalar(Math.cos((k * Math.PI) / 2)).addScaledVector(across, Math.sin((k * Math.PI) / 2));
    const o = (y: number) => centre(y).addScaledVector(dir, 0.38);
    p.add("galv", tube(o(a.y + cageFrom), o(b.y), 0.01, 4));
  }
}

/** A handrail (top and knee rails on posts) along a polyline, h above it. */
export function rail(p: SP, pts: THREE.Vector3[], h = 1.05, finish: SiteFinish = "yellow") {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    for (const f of [1, 0.5]) p.add(finish, tube(a.clone().setY(a.y + h * f), b.clone().setY(b.y + h * f), 0.022, 6));
    const n = Math.max(1, Math.round(a.distanceTo(b) / 1.5));
    for (let k = 0; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      p.add(finish, tube(q, q.clone().setY(q.y + h), 0.022, 6));
    }
  }
}

/** A grated walkway from a to b (level), w wide, with rails both sides and a light truss underneath. */
export function walkway(p: SP, a: THREE.Vector3, b: THREE.Vector3, w = 0.9) {
  const d = b.clone().sub(a).setY(0).normalize();
  const n = V(-d.z, 0, d.x);
  const len = a.distanceTo(b);
  const deck = new THREE.BoxGeometry(len, 0.06, w).rotateY(-Math.atan2(d.z, d.x)).translate((a.x + b.x) / 2, a.y, (a.z + b.z) / 2);
  p.add("grate", deck);
  for (const s of [-1, 1]) {
    const off = n.clone().multiplyScalar((s * w) / 2);
    rail(p, [a.clone().add(off), b.clone().add(off)], 1.05, "galv");
    // the truss: a bottom chord and diagonals
    const lo = (t: number) => a.clone().lerp(b, t).add(off).setY(a.y - 0.8);
    p.add("galvDark", tube(lo(0), lo(1), 0.03, 6));
    const k = Math.max(2, Math.round(len / 1.6));
    for (let i = 0; i < k; i++) p.add("galvDark", tube(a.clone().lerp(b, i / k).add(off), lo((i + 1) / k), 0.02, 4));
  }
}

/** Steel lattice: the four legs of a square tower (half-width hw) from y0 to y1, with rings and X bracing every `bay` m. */
export function latticeTower(p: SP, x: number, z: number, y0: number, y1: number, hw: number, bay = 3) {
  const c = [V(-hw, 0, -hw), V(hw, 0, -hw), V(hw, 0, hw), V(-hw, 0, hw)].map((v) => v.add(V(x, 0, z)));
  for (const k of c) p.add("galvDark", beam(k.clone().setY(y0), k.clone().setY(y1), 0.1));
  for (let y = y0; y < y1 - 0.1; y += bay) {
    const y2 = Math.min(y1, y + bay);
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      p.add("galvDark", beam(a.clone().setY(y2), b.clone().setY(y2), 0.06));
      p.add("galvDark", beam(a.clone().setY(y), b.clone().setY(y2), 0.04));
      p.add("galvDark", beam(b.clone().setY(y), a.clone().setY(y2), 0.04));
    }
  }
}

/**
 * A pitched-roof building on the rectangle x0–x1 × z0–z1 (ridge along x): clad walls to the
 * eave, gable ends, a ribbed roof with a small overhang. `open` leaves the z1 (front) wall out.
 */
export function building(p: SP, x0: number, x1: number, z0: number, z1: number, y: number, eave: number, rise: number, open = false, cut?: { x0: number; x1: number }) {
  const t = 0.12, zm = (z0 + z1) / 2;
  p.add("clad", slabM(x0, x1, y, y + eave, z0, z0 + t));
  if (!open) p.add("clad", slabM(x0, x1, y, y + eave, z1 - t, z1));
  for (const x of [x0, x1 - t]) {
    p.add("clad", slabM(x, x + t, y, y + eave, z0, z1));
    const g = new THREE.Shape([new THREE.Vector2(z0, 0), new THREE.Vector2(z1, 0), new THREE.Vector2(zm, rise)]);
    p.add("clad", uvMeters(new THREE.ExtrudeGeometry(g, { depth: t, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + t, y + eave, 0)));
  }
  pitchedRoof(p, x0, x1, z0, z1, y + eave, rise, cut);
}

/** Optional cut opens the front slope over a viewing bay. */
export function pitchedRoof(p: SP, x0: number, x1: number, z0: number, z1: number, top: number, rise: number, cut?: { x0: number; x1: number }) {
  const o = 0.4, zm = (z0 + z1) / 2;
  // the two roof planes
  const slope = Math.hypot(zm - z0 + o, rise + o * (rise / (zm - z0)));
  for (const s of [-1, 1]) {
    const spans = cut && s === 1 ? [[x0 - o, cut.x0], [cut.x1, x1 + o]] : [[x0 - o, x1 + o]];
    for (const [left, right] of spans) {
      const plane = new THREE.BoxGeometry(right - left, 0.06, slope);
      plane.rotateX(s * Math.atan2(rise, zm - z0));
      plane.translate((left + right) / 2, top + rise / 2 - 0.02, zm + (s * (zm - z0 + o)) / 2);
      p.add("roof", uvMeters(plane));
    }
  }
  p.add("galvDark", tube(V(x0 - o, top + rise + 0.02, zm), V(x1 + o, top + rise + 0.02, zm), 0.08, 6)); // ridge cap
  for (const z of [z0 - o, z1 + o]) p.add("galvDark", tube(V(x0 - o, top - o * (rise / (zm - z0)), z), V(x1 + o, top - o * (rise / (zm - z0)), z), 0.07, 8)); // gutters
}

// ── fences: mesh panels, posts, strainer assemblies, tube gates ─────────────────────────

export type Strip = { pts: THREE.Vector3[]; h: number };

/** Mesh panels between consecutive posts, from just above the ground to h above it (u = metres along, v = 0–1 up the panel). */
export function stripGeometry({ pts, h }: Strip) {
  const pos: number[] = [], uv: number[] = [];
  let u = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    const q = [[a, 0, u], [b, 0, u + l], [b, 1, u + l], [a, 0, u], [b, 1, u + l], [a, 1, u]] as const;
    for (const [p, v, uu] of q) {
      pos.push(p.x, p.y + 0.05 + v * h, p.z);
      uv.push(uu, v);
    }
    u += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Posts along a polyline every `every` metres (on the ground), skipping any gaps. */
export function posts(line: Pt[], every: number, gaps: [Pt, number][] = []) {
  const runs: THREE.Vector3[][] = [[]];
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / every));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      if (gaps.some(([g, w]) => Math.hypot(x - g[0], z - g[1]) < w / 2)) {
        if (runs[runs.length - 1].length) runs.push([]);
        continue;
      }
      runs[runs.length - 1].push(V(x, groundAt(x, z), z));
    }
  }
  return runs.filter((r) => r.length > 1);
}

/** A timber strainer assembly at p, braced toward `dir`: two strainers, the brace rail, the diagonal tie. */
export function strainer(p: Parts<SiteFinish>, at: THREE.Vector3, dir: THREE.Vector3) {
  const b = at.clone().addScaledVector(dir, 2.4).setY(groundAt(at.x + dir.x * 2.4, at.z + dir.z * 2.4));
  for (const q of [at, b]) p.add("wood", vcyl(q.x, q.z, q.y - 0.3, q.y + 1.55, 0.09, 8));
  p.add("wood", beam(at.clone().setY(at.y + 1.1), b.clone().setY(b.y + 1.1), 0.09, 0.09));
  p.add("dark", tube(at.clone().setY(at.y + 0.2), b.clone().setY(b.y + 1.1), 0.006, 3));
}

/** A galvanised tube field gate, hinged at `hinge`, its leaf `len` long swung to angle `a` (radians, from +x). */
export function gate(p: Parts<SiteFinish>, hinge: THREE.Vector3, len: number, a: number, h = 1.5) {
  const d = V(Math.cos(a), 0, Math.sin(a));
  p.add("galv", vcyl(hinge.x, hinge.z, hinge.y - 0.4, hinge.y + h + 0.2, 0.08, 10));
  const at = (t: number, y: number) => hinge.clone().addScaledVector(d, t).setY(hinge.y + y);
  for (const y of [0.25, 0.6, 0.95, 1.3, h]) p.add("galv", tube(at(0.1, y), at(len, y), 0.025, 6));
  for (const t of [0.1, len / 2, len]) p.add("galv", tube(at(t, 0.25), at(t, h), 0.025, 6));
  p.add("galv", tube(at(0.1, h), at(len / 2, 0.25), 0.02, 5));
}

