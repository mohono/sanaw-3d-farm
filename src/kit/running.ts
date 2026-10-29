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

/** The loop a crawler belt runs round: two idlers `len` apart (centres at y = r), as an arc-length sampler. */
export function crawlerPath(len: number, r: number) {
  const straight = len, arc = Math.PI * r;
  const total = 2 * straight + 2 * arc;
  /** point and outward normal at distance s round the loop (starting bottom-rear, running forward along the ground) */
  const at = (s: number) => {
    s = ((s % total) + total) % total;
    if (s < straight) return { p: V(-len / 2 + s, 0, 0), n: V(0, -1, 0) };
    s -= straight;
    if (s < arc) {
      const a = -Math.PI / 2 + s / r;
      return { p: V(len / 2 + Math.cos(a) * r, r + Math.sin(a) * r, 0), n: V(Math.cos(a), Math.sin(a), 0) };
    }
    s -= arc;
    if (s < straight) return { p: V(len / 2 - s, 2 * r, 0), n: V(0, 1, 0) };
    s -= straight;
    const a = Math.PI / 2 + s / r;
    return { p: V(-len / 2 + Math.cos(a) * r, r + Math.sin(a) * r, 0), n: V(Math.cos(a), Math.sin(a), 0) };
  };
  return { total, at };
}

/** A rubber crawler belt (no lugs) of width w and thickness t round the loop. */
export function crawlerBelt(len: number, r: number, w: number, t = 0.07) {
  const path = crawlerPath(len, r);
  const n = 72;
  const pos: number[] = [];
  const ring = (i: number) => {
    const { p, n: nn } = path.at((i / n) * path.total);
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

/** One chevron lug of a crawler belt, its base at the origin, standing up along +y. */
export function crawlerLug(w: number) {
  const parts = [-1, 1].map((s) => plain(new THREE.BoxGeometry(0.07, 0.05, w * 0.48).rotateY(s * 0.5).translate(0, 0.025, s * w * 0.23)));
  return mergeGeometries(parts);
}

/** Lug placements round the loop, `phase` metres of travel along it (moves the lugs as the machine drives). */
export function crawlerLugMatrices(len: number, r: number, t: number, pitch: number, phase: number, z: number, out: THREE.Matrix4[] = []) {
  const path = crawlerPath(len, r);
  const count = Math.floor(path.total / pitch);
  const q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const { p, n } = path.at(i * (path.total / count) + phase);
    q.setFromUnitVectors(up, n);
    (out[i] ??= new THREE.Matrix4()).compose(V(p.x + n.x * t, p.y + n.y * t, z), q, V(1, 1, 1));
  }
  out.length = count;
  return out;
}
