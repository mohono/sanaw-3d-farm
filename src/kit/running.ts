import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { plain, V } from "./geo";

// Running gear for farm machines: lugged agricultural tyres on their rims, and rubber crawler
// tracks. Everything is built with the axle along z, centred on the origin.

/**
 * A lugged ag tyre of outer radius r and width w: a rounded carcass with chevron lugs across the
 * tread (two staggered rows, as on a traction tyre) and, separately, the rim it sits on.
 */
export function lugTyre(r: number, w: number, lugs = 22, rimRatio = 0.6) {
  const rr = r * rimRatio;
  const lugH = r * 0.055;
  const body = r - lugH * 0.6;
  // the carcass: a rounded cross-section turned round the axle
  const prof = [
    [rr, -w / 2],
    [body * 0.9, -w / 2],
    [body * 0.975, -w * 0.46],
    [body, -w * 0.34],
    [body, w * 0.34],
    [body * 0.975, w * 0.46],
    [body * 0.9, w / 2],
    [rr, w / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const carcass = new THREE.LatheGeometry(prof, 40).rotateX(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [plain(carcass)];
  // chevron lugs: each a bar from the centre line out to the shoulder, angled back
  const len = w * 0.56, lugW = Math.min(0.09, r * 0.09);
  for (let k = 0; k < lugs; k++)
    for (const side of [-1, 1]) {
      const g = new THREE.BoxGeometry(lugW, lugH * 1.4, len);
      g.rotateY(side * 0.62); // the chevron
      g.translate(0, body + lugH * 0.35, side * w * 0.25);
      g.rotateZ(((k + (side > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2);
      parts.push(plain(g));
    }
  // rim: the disc, a dished centre, the hub and its nuts
  const rim: THREE.BufferGeometry[] = [];
  rim.push(plain(new THREE.CylinderGeometry(rr, rr, w * 0.92, 28, 1, true).rotateX(Math.PI / 2)));
  for (const s of [-1, 1]) {
    rim.push(plain(new THREE.CircleGeometry(rr * 0.98, 28).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, s * w * 0.12)));
    rim.push(plain(new THREE.CylinderGeometry(rr * 0.3, rr * 0.34, 0.12, 16).rotateX(Math.PI / 2).translate(0, 0, s * (w * 0.12 + 0.05))));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      rim.push(plain(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * rr * 0.42, Math.sin(a) * rr * 0.42, s * (w * 0.12 + 0.03))));
    }
  }
  return { tyre: mergeGeometries(parts), rim: mergeGeometries(rim) };
}

export type Wheel = { x: number; y: number; r: number };
/** A belt loop: its length, and a point with its outward normal at distance s round it (running forward along the bottom). */
export type Loop = { total: number; at: (s: number) => { p: THREE.Vector3; n: THREE.Vector3 } };

/** The loop a belt runs round a set of wheels (idlers, drive wheel, rollers): the convex hull of the circles. */
export function beltLoop(wheels: Wheel[]): Loop {
  const pts: [number, number][] = [];
  for (const w of wheels) for (let k = 0; k < 64; k++) pts.push([w.x + Math.cos((k / 64) * Math.PI * 2) * w.r, w.y + Math.sin((k / 64) * Math.PI * 2) * w.r]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  // counter-clockwise (x forward, y up): along the bottom running forward, up the front, back over the top
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  const cum = [0];
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const at = (s: number) => {
    s = ((s % total) + total) % total;
    let lo = 0, hi = hull.length;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= s) lo = m;
      else hi = m;
    }
    const a = hull[lo], b = hull[(lo + 1) % hull.length];
    const f = (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1);
    const tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) || 1;
    return { p: V(a[0] + tx * f, a[1] + ty * f, 0), n: V(ty / len, -tx / len, 0) };
  };
  return { total, at };
}

/** The loop a crawler belt runs round: two idlers `len` apart (centres at y = r). */
export function crawlerPath(len: number, r: number) {
  return beltLoop([
    { x: -len / 2, y: r, r },
    { x: len / 2, y: r, r },
  ]);
}

/** A rubber belt of width w and thickness t round a loop. */
export function beltGeometry(loop: Loop, w: number, t = 0.07) {
  const n = 96;
  const pos: number[] = [];
  const ring = (i: number) => {
    const { p, n: nn } = loop.at((i / n) * loop.total);
    const o = p.clone().addScaledVector(nn, t);
    return [
      [p.x, p.y, -w / 2],
      [o.x, o.y, -w / 2],
      [o.x, o.y, w / 2],
      [p.x, p.y, w / 2],
    ];
  };
  for (let i = 0; i < n; i++) {
    const a = ring(i), b = ring(i + 1);
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      pos.push(...a[k], ...b[k1], ...b[k], ...a[k], ...a[k1], ...b[k1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A rubber crawler belt (no lugs) of width w and thickness t round two idlers. */
export function crawlerBelt(len: number, r: number, w: number, t = 0.07) {
  return beltGeometry(crawlerPath(len, r), w, t);
}

/** One chevron lug of a crawler belt, its base at the origin, standing up along +y. */
export function crawlerLug(w: number) {
  const parts = [-1, 1].map((s) => plain(new THREE.BoxGeometry(0.07, 0.05, w * 0.48).rotateY(s * 0.5).translate(0, 0.025, s * w * 0.23)));
  return mergeGeometries(parts);
}

/** Lug placements round a loop, `phase` metres of travel along it (moves the lugs as the machine drives). */
export function loopLugMatrices(loop: Loop, t: number, pitch: number, phase: number, z: number, out: THREE.Matrix4[] = []) {
  const count = Math.floor(loop.total / pitch);
  const q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const { p, n } = loop.at(i * (loop.total / count) + phase);
    q.setFromUnitVectors(up, n);
    (out[i] ??= new THREE.Matrix4()).compose(V(p.x + n.x * t, p.y + n.y * t, z), q, V(1, 1, 1));
  }
  out.length = count;
  return out;
}

const loops = new Map<string, Loop>();
/** Lug placements round a two-idler crawler (see loopLugMatrices). */
export function crawlerLugMatrices(len: number, r: number, t: number, pitch: number, phase: number, z: number, out: THREE.Matrix4[] = []) {
  const key = `${len}|${r}`;
  if (!loops.has(key)) loops.set(key, crawlerPath(len, r));
  return loopLugMatrices(loops.get(key)!, t, pitch, phase, z, out);
}

/**
 * A road tyre (radius r, width w) with its tread grooves, and its steel disc wheel: the
 * truck's wheels. `dual` adds the inner tyre of a twin pair, w + 0.04 inboard.
 */
export function roadWheel(r: number, w: number, dual = false) {
  const tyres: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [];
  for (const off of dual ? [0, -(w + 0.04)] : [0]) {
    const prof = [
      [r * 0.58, -w / 2],
      [r * 0.95, -w / 2],
      [r, -w * 0.38],
      [r, w * 0.38],
      [r * 0.95, w / 2],
      [r * 0.58, w / 2],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    tyres.push(plain(new THREE.LatheGeometry(prof, 36).rotateX(Math.PI / 2).translate(0, 0, off)));
    for (const z of [-w * 0.2, 0, w * 0.2]) tyres.push(plain(new THREE.TorusGeometry(r * 0.996, 0.012, 4, 36).translate(0, 0, off + z)));
  }
  rims.push(plain(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 0.9, 24, 1, true).rotateX(Math.PI / 2)));
  rims.push(plain(new THREE.CircleGeometry(r * 0.55, 24).translate(0, 0, w * 0.2)));
  rims.push(plain(new THREE.CylinderGeometry(r * 0.2, r * 0.24, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, w * 0.26)));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    rims.push(plain(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, w * 0.24)));
  }
  return { tyre: mergeGeometries(tyres), rim: mergeGeometries(rims) };
}
