import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The shared kit for everything built in code: vehicles, machines, buildings. Shapes are made in
// a local frame (vehicles: x forward, y up, z across, so a vehicle's left side is −z), then
// gathered per material and merged, so even a detailed machine is a handful of draw calls.

/** A point on the ground plane: (x, z), metres. */
export type Pt = [number, number];

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A side profile (x forward, y up) extruded across the width (z), centred, with a small bevel. */
export function prism(profile: [number, number][], width: number, cz = 0, bevel = 0.035) {
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  return g.translate(0, 0, -width / 2 + cz);
}

/** Box spanning x0–x1, y0–y1, centred across the width (z), optionally shifted by cz. */
export function box(x0: number, x1: number, y0: number, y1: number, width: number, cz = 0) {
  return new THREE.BoxGeometry(x1 - x0, y1 - y0, width).translate((x0 + x1) / 2, (y0 + y1) / 2, cz);
}

/** A cross-section (z across, y up) extruded along x from x0 to x1: body shells with chamfered corners. */
export function slab(section: [number, number][], x0: number, x1: number) {
  const shape = new THREE.Shape(section.map(([z, y]) => new THREE.Vector2(-z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0);
}

/** Box spanning all three ranges. */
export function box3(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  return new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** The same part on both sides, at ±z. */
export const pair = (geo: () => THREE.BufferGeometry, z: number) => [geo().translate(0, 0, z), geo().translate(0, 0, -z)];

/** A round bar or pipe from a to b. */
export function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 10, r1 = r) {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r1, r, d.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** A square-section member from a to b (w thick, h deep), as one geometry. */
export function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
  const d = b.clone().sub(a);
  const g = new THREE.BoxGeometry(w, d.length(), h);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** A cylinder with its axis across the vehicle (z): wheels, rollers, drums. */
export function drum(x: number, y: number, z: number, r: number, w: number, sides = 20) {
  return new THREE.CylinderGeometry(r, r, w, sides).rotateX(Math.PI / 2).translate(x, y, z);
}

/** A member from a to b as an instance matrix of a unit box (for big instanced frames). */
export function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
  const d = b.clone().sub(a);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(w, len, h));
}

/** Paint every vertex of a geometry one colour (and drop what merged meshes don't use). */
export function tint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const g = (geo.index ? geo.toNonIndexed() : geo).deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** A plain geometry ready to merge with others: non-indexed, with position, normal and uv (zeros where it had none). */
export function plain(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
  if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2));
  return g;
}

/**
 * Texture coordinates in metres, projected along each face's main axis (walls get (along, up),
 * floors and roofs get (x, z)): so tiling textures keep one scale on any building.
 */
export function uvMeters(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.getAttribute("position"), n = g.getAttribute("normal");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.set([p.getX(i), p.getZ(i)], i * 2);
    else if (ax >= az) uv.set([p.getZ(i), p.getY(i)], i * 2);
    else uv.set([p.getX(i), p.getY(i)], i * 2);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Parts gathered by material key, merged into one geometry each. A machine adds every static
 * piece here and keeps only its moving pieces as separate meshes.
 */
export class Parts<K extends string = string> {
  private by = new Map<K, THREE.BufferGeometry[]>();
  add(key: K, ...geos: THREE.BufferGeometry[]) {
    const list = this.by.get(key) ?? [];
    list.push(...geos.map(plain));
    this.by.set(key, list);
    return this;
  }
  /** Bake a transform into everything added from now on by `fn`. */
  with(m: THREE.Matrix4, fn: (p: Parts<K>) => void) {
    const sub = new Parts<K>();
    fn(sub);
    for (const [k, list] of sub.by) this.add(k, ...list.map((g) => g.applyMatrix4(m)));
    return this;
  }
  build() {
    const out = new Map<K, THREE.BufferGeometry>();
    for (const [k, list] of this.by) out.set(k, mergeGeometries(list));
    return out;
  }
}
