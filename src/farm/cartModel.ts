import * as THREE from "three";
import { realize } from "../real/realize";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { beam, box, drum, Parts, plain, prism, slab, tube, V } from "../kit/geo";
import { beltGeometry, beltLoop, crawlerLug, type Wheel } from "../kit/running";
import type { Finish } from "../kit/livery";

// The grain-cart outfit: an articulated four-track tractor of the biggest class (about 8.5 m
// long, cab roof 3.75 m) pulling a tracked grain cart of about 1,200 bushels (bin 6.2 m long,
// 3.45 m high) with its folding front-corner auger. Local frames: x forward, y up, z across
// (left is −z), on the ground. The tractor's origin is its articulation joint; the cart's is
// the middle of its tracks.

export const tractor = {
  /** track units: centre ahead/behind the joint, centre-line offset, belt width */
  trackX: 1.95,
  trackZ: 1.52,
  trackW: 0.76,
  /** drawbar pin, behind the joint */
  hitchX: -4.2,
  beacon: [0.7, 3.86, 0] as [number, number, number],
};

export const cart = {
  hitchX: 5.0,
  trackZ: 1.55,
  trackW: 0.76,
  /** bin: length x0–x1, inside cross-section half-width at the rim, rim and floor heights */
  bin: { x0: -3.2, x1: 3.0, half: 1.9, rim: 3.45, floor: 1.25, knee: 2.35, trough: 0.45 },
  /** corner auger: the lower tube's axis (front-left corner), the fold pivot's height, the upper tube's length */
  /** folded, the upper tube lies back diagonally over the bin (yaw); unfolding swings it up and over to the left */
  auger: { x: 2.72, z: -1.45, pivot: 3.98, len: 4.4, r: 0.25, unfold: -2.7, foldYaw: -0.55 },
};
/** Tongue: from the tractor's articulation joint back to the cart's track centre, along the path. */
export const CART_TONGUE = cart.hitchX - tractor.hitchX;
/** Where the unfolded auger's spout is, in the cart's frame. */
export const cartSpout = (() => {
  const a = cart.auger;
  const dir = V(0, 0, 1).applyAxisAngle(V(1, 0, 0), a.unfold);
  return V(a.x, a.pivot, a.z).addScaledVector(dir, a.len).add(V(0, -0.45, 0));
})();

type P = Parts<Finish>;
const T = 0.07; // belt thickness

/** A quad-track unit: drive wheel on top, idlers fore and aft, rollers between; the belt and the wheels. */
export function quadTrackWheels(): Wheel[] {
  return [
    { x: 0, y: 0.98 + T, r: 0.5 },
    { x: 0.98, y: 0.36 + T, r: 0.36 },
    { x: -0.98, y: 0.36 + T, r: 0.36 },
    { x: 0.33, y: 0.17 + T, r: 0.17 },
    { x: -0.33, y: 0.17 + T, r: 0.17 },
  ];
}
export function cartTrackWheels(): Wheel[] {
  return [
    { x: 1.1, y: 0.42 + T, r: 0.42 },
    { x: -1.1, y: 0.42 + T, r: 0.42 },
    { x: 0.37, y: 0.16 + T, r: 0.16 },
    { x: -0.37, y: 0.16 + T, r: 0.16 },
  ];
}

function trackUnit(p: P, cx: number, z: number, w: number, wheels: Wheel[], frame: boolean) {
  const loop = beltLoop(wheels);
  p.add("rubber", beltGeometry(loop, w, T).translate(cx, 0, z));
  for (const wh of wheels) {
    p.add(wh.r > 0.3 ? "chassis" : "steel", drum(cx + wh.x, wh.y, z, wh.r - 0.04, w * (wh.r > 0.3 ? 0.62 : 0.5), 22));
    if (wh.r > 0.3) p.add("rim", drum(cx + wh.x, wh.y, z, wh.r * 0.45, w * 0.7, 12));
  }
  if (frame) p.add("chassis", box(cx - 1.0, cx + 1.0, 0.3, 0.55, w * 0.45, z));
}

function handrail(p: P, a: THREE.Vector3, b: THREE.Vector3, h: number) {
  p.add("steel", tube(a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.02, 6));
  const n = Math.max(1, Math.round(a.distanceTo(b) / 0.7));
  for (let k = 0; k <= n; k++) {
    const q = a.clone().lerp(b, k / n);
    p.add("steel", tube(q, q.clone().setY(q.y + h), 0.018, 6));
  }
}

/** The tractor's front half (engine, cab, front tracks) about the joint, and its rear half (rear tracks, hitch). */
export function buildTractor() {
  return realize("cartTractor", buildTractorBuilt());
}

function buildTractorBuilt() {
  const front = new Parts<Finish>(), rear = new Parts<Finish>();
  const { trackX, trackZ, trackW, hitchX } = tractor;
  const wheels = quadTrackWheels();
  for (const s of [-1, 1]) {
    trackUnit(front, trackX, s * trackZ, trackW, wheels, true);
    trackUnit(rear, -trackX, s * trackZ, trackW, wheels, true);
  }
  // --- front half ---
  const f = front;
  f.add("chassis", box(0.15, 4.35, 0.62, 1.3, 1.1)); // frame
  f.add("chassis", box(trackX - 0.3, trackX + 0.3, 0.75, 1.12, trackZ * 2 - 0.4)); // front axle
  // the hood: long, chamfered, with the teal line and louvres down its flanks
  f.add("paint", slab([[-0.64, 1.28], [0.64, 1.28], [0.64, 2.32], [0.5, 2.5], [-0.5, 2.5], [-0.64, 2.32]], 1.65, 4.3));
  for (const s of [-1, 1]) {
    f.add("accent", box(1.7, 4.28, 2.05, 2.13, 0.02, s * 0.65));
    for (let x = 2.4; x < 3.9; x += 0.3) f.add("black", box(x, x + 0.16, 1.45, 1.9, 0.02, s * 0.645));
    f.add("lamp", box(4.24, 4.3, 2.08, 2.26, 0.34, s * 0.42)); // headlights high on the hood's nose
  }
  f.add("black", box(4.28, 4.36, 1.32, 2.25, 1.0)); // grille
  for (let y = 1.4; y < 2.2; y += 0.09) f.add("chassis", box(4.33, 4.39, y, y + 0.035, 0.96));
  // front ballast: a stack of weights on the nose bracket
  f.add("chassis", box(4.3, 4.55, 0.7, 1.32, 0.9));
  for (let k = 0; k < 6; k++) f.add("chassis", box(4.55, 4.88, 0.72 + k * 0.1, 0.8 + k * 0.1, 1.12));
  // exhaust stack and air pre-cleaner just ahead of the cab
  f.add("steel", tube(V(1.95, 2.5, 0.38), V(1.95, 3.65, 0.38), 0.075, 12));
  f.add("black", tube(V(1.95, 3.65, 0.38), V(1.96, 3.72, 0.38), 0.09, 12));
  f.add("chassis", tube(V(1.95, 2.5, -0.38), V(1.95, 3.15, -0.38), 0.15, 14));
  f.add("black", tube(V(1.95, 3.15, -0.38), V(1.95, 3.22, -0.38), 0.18, 14));
  // fenders over the front tracks
  for (const s of [-1, 1]) f.add("paint", prism([[trackX - 1.25, 1.36], [trackX + 1.0, 1.36], [trackX + 1.28, 1.02], [trackX + 1.38, 1.08], [trackX + 1.1, 1.48], [trackX - 1.25, 1.48]], trackW + 0.12, s * trackZ, 0.015));
  // cab: base, glass, pillars, roof with visor lights and the beacon, mirrors
  f.add("paint", box(-0.4, 1.65, 1.3, 1.95, 1.75));
  f.add("chassis", box(-0.4, 1.65, 1.3, 1.36, 2.0)); // cab floor step
  f.add("glass", prism([[-0.35, 1.95], [1.6, 1.95], [1.48, 3.55], [-0.3, 3.55]], 1.96, 0, 0.02));
  for (const s of [-1, 1]) {
    for (const [a, b] of [[V(1.6, 1.95, s * 0.98), V(1.48, 3.55, s * 0.98)], [V(-0.35, 1.95, s * 0.98), V(-0.3, 3.55, s * 0.98)], [V(0.6, 1.95, s * 0.98), V(0.6, 3.55, s * 0.98)]] as const)
      f.add("chassis", tube(a, b, 0.04, 8));
    f.add("chassis", tube(V(1.4, 3.3, s * 0.98), V(1.55, 3.25, s * 1.42), 0.022, 6));
    f.add("chassis", box(1.45, 1.58, 2.85, 3.3, 0.24, s * 1.45));
    f.add("glass", box(1.44, 1.46, 2.88, 3.27, 0.2, s * 1.45));
  }
  f.add("roof", box(-0.5, 1.75, 3.55, 3.76, 2.14));
  for (let k = 0; k < 4; k++) f.add("lamp", box(1.72, 1.79, 3.6, 3.7, 0.22, -0.6 + k * 0.4));
  f.add("chassis", tube(V(...tractor.beacon).setY(3.76), V(...tractor.beacon).setY(3.8), 0.06, 10));
  // fuel tanks along both sides under the cab, and the ladder up to the door on the left
  for (const s of [-1, 1]) f.add("chassis", box(-0.35, 1.25, 0.72, 1.28, 0.42, s * 0.82));
  for (let k = 0; k < 4; k++) f.add("steel", box(0.15, 0.6, 0.45 + k * 0.32, 0.48 + k * 0.32, 0.3, -1.06));
  handrail(f, V(0.1, 1.95, -1.0), V(0.1, 0.5, -1.15), 0.0);
  f.add("chassis", box(-0.25, 0.25, 0.6, 1.3, 0.5)); // the articulation hinge

  // --- rear half ---
  const r = rear;
  r.add("chassis", box(-4.05, -0.15, 0.62, 1.3, 1.1));
  r.add("chassis", box(-trackX - 0.3, -trackX + 0.3, 0.75, 1.12, trackZ * 2 - 0.4)); // rear axle
  r.add("paint", box(-3.35, -0.35, 1.3, 1.72, 1.3)); // rear deck over the transmission
  r.add("chassis", box(-3.4, -0.3, 1.72, 1.78, 1.36));
  for (const s of [-1, 1]) {
    r.add("paint", prism([[-trackX - 1.0, 1.36], [-trackX + 1.25, 1.36], [-trackX + 1.25, 1.48], [-trackX - 1.1, 1.48], [-trackX - 1.38, 1.08], [-trackX - 1.28, 1.02]], trackW + 0.12, s * trackZ, 0.015));
    r.add("tail", box(-trackX - 1.32, -trackX - 1.28, 1.2, 1.32, 0.2, s * (trackZ + 0.2)));
    r.add("amber", box(-trackX - 1.32, -trackX - 1.28, 1.36, 1.44, 0.14, s * (trackZ + 0.2)));
    r.add("chassis", beam(V(-3.6, 0.85, s * 0.45), V(-4.4, 0.6, s * 0.35), 0.1)); // three-point arms, raised
  }
  r.add("chassis", box(-4.05, -3.55, 0.45, 0.68, 0.5)); // drawbar
  r.add("steel", tube(V(hitchX, 0.4, 0), V(hitchX, 0.8, 0), 0.04, 8)); // its pin
  r.add("black", box(-3.6, -3.4, 1.05, 1.25, 0.9)); // hydraulic couplers
  return { front: front.build(), rear: rear.build(), lug: crawlerLug(tractor.trackW) };
}

/** The bin's inside cross-section (z, y), filled up to height y: the grain's section at that level. */
function fillSection(y: number): [number, number][] {
  // just inside the walls
  const { rim, floor, knee } = cart.bin, half = cart.bin.half - 0.1, trough = cart.bin.trough - 0.05;
  const ring: [number, number][] = [[-trough, floor + 0.08], [trough, floor + 0.08], [half, knee + 0.06], [half, rim], [-half, rim], [-half, knee + 0.06]];
  const out: [number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (a[1] <= y) out.push(a);
    if ((a[1] < y) !== (b[1] < y)) {
      const t = (y - a[1]) / (b[1] - a[1]);
      out.push([a[0] + (b[0] - a[0]) * t, y]);
    }
  }
  return out;
}

/** Grain in the cart at `levels` fill levels (0–1): the level surface, and above the rim a mound. */
export function cartFillGeometries(levels = 16) {
  const { x0, x1, rim, floor } = cart.bin;
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= levels; i++) {
    const f = i / levels;
    const y = floor + 0.16 + Math.min(1, f / 0.8) * (rim - 0.19 - floor);
    const parts = [plain(slab(fillSection(y), x0 + 0.1, x1 - 0.1))];
    const mound = Math.max(0, (f - 0.8) / 0.2);
    if (mound > 0) {
      const g = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      parts.push(plain(g.scale((x1 - x0) / 2 - 0.15, 0.7 * mound, cart.bin.half - 0.1).translate((x0 + x1) / 2, y, 0)));
    }
    out.push(mergeGeometries(parts));
  }
  return out;
}

export function buildCart() {
  return realize("cart", buildCartBuilt());
}

function buildCartBuilt() {
  const p = new Parts<Finish>();
  const { bin, trackZ, trackW, hitchX } = cart;
  for (const s of [-1, 1]) trackUnit(p, 0, s * trackZ, trackW, cartTrackWheels(), true);
  p.add("chassis", box(-1.5, 1.5, 0.72, 1.2, trackZ * 2 - 0.3)); // axle frame
  p.add("chassis", box(-2.8, 2.8, 0.95, 1.3, 1.2)); // main frame under the bin
  // the bin: a U-section shell with end walls, rims and the teal band
  const out: [number, number][] = [[-bin.half, bin.rim], [-bin.half, bin.knee], [-bin.trough, bin.floor], [bin.trough, bin.floor], [bin.half, bin.knee], [bin.half, bin.rim]];
  const th = 0.06;
  const inner = out.map(([z, y]) => [z * ((bin.half - th) / bin.half), y + (y < bin.rim ? th : 0)] as [number, number]).reverse();
  p.add("paint", slab([...out, ...inner].map(([z, y]) => [-z, y] as [number, number]), bin.x0, bin.x1));
  const endWall = (x: number) => slab(out.map(([z, y]) => [-z, y] as [number, number]), x - th / 2, x + th / 2);
  p.add("paint", endWall(bin.x0), endWall(bin.x1));
  for (const s of [-1, 1]) {
    p.add("chassis", box(bin.x0 - 0.04, bin.x1 + 0.04, bin.rim - 0.02, bin.rim + 0.07, 0.12, s * bin.half));
    p.add("accent", box(bin.x0 + 0.1, bin.x1 - 0.1, bin.rim - 0.42, bin.rim - 0.32, 0.02, s * (bin.half + 0.01)));
    // vertical stiffeners down the flat upper sides
    for (let x = bin.x0 + 0.6; x < bin.x1 - 0.3; x += 1.2) p.add("paint", box(x, x + 0.08, bin.knee, bin.rim - 0.03, 0.06, s * (bin.half + 0.02)));
  }
  p.add("chassis", box(bin.x1 - 0.04, bin.x1 + 0.04, bin.rim - 0.02, bin.rim + 0.07, bin.half * 2 + 0.1));
  p.add("chassis", box(bin.x0 - 0.04, bin.x0 + 0.04, bin.rim - 0.02, bin.rim + 0.07, bin.half * 2 + 0.1));
  // the roll tarp, rolled up along the right rim (open), and its crank
  p.add("black", tube(V(bin.x0, bin.rim + 0.16, bin.half - 0.05), V(bin.x1, bin.rim + 0.16, bin.half - 0.05), 0.11, 12));
  p.add("steel", tube(V(bin.x0 - 0.05, bin.rim + 0.16, bin.half - 0.05), V(bin.x0 - 0.3, 1.6, bin.half + 0.1), 0.02, 6));
  // a sight window and a ladder on the front wall
  p.add("glass", box(bin.x1 + 0.03, bin.x1 + 0.05, 2.6, 3.1, 0.5, 0.5));
  for (let k = 0; k < 6; k++) p.add("steel", box(bin.x1 + 0.05, bin.x1 + 0.12, 1.4 + k * 0.36, 1.43 + k * 0.36, 0.42, 1.25));
  for (const z of [1.04, 1.46]) p.add("steel", tube(V(bin.x1 + 0.1, 1.3, z), V(bin.x1 + 0.1, bin.rim + 0.4, z), 0.02, 6));
  // tongue: an A-frame drawbar to the hitch, its jack folded up, hoses and the PTO shaft beside it
  for (const s of [-1, 1]) p.add("chassis", beam(V(bin.x1 - 0.2, 1.15, s * 0.6), V(hitchX - 0.25, 0.66, s * 0.08), 0.16, 0.2));
  p.add("chassis", box(hitchX - 0.45, hitchX + 0.05, 0.56, 0.72, 0.3));
  p.add("steel", tube(V(hitchX - 1.1, 0.75, 0.32), V(hitchX - 1.1, 1.25, 0.32), 0.05, 8));
  p.add("black", tube(V(bin.x1, 1.0, -0.4), V(hitchX - 0.1, 0.72, -0.15), 0.035, 8));
  // the corner auger's lower tube and gearbox (the folding upper tube is separate)
  const a = cart.auger;
  p.add("paint", tube(V(a.x, bin.floor, a.z), V(a.x, a.pivot - 0.1, a.z), a.r + 0.03, 16));
  p.add("chassis", box(a.x - 0.3, a.x + 0.3, a.pivot - 0.32, a.pivot + 0.05, 0.55, a.z));
  // lights: tail lamps, amber corner markers, the slow-vehicle triangle
  for (const s of [-1, 1]) {
    p.add("tail", box(bin.x0 - 0.06, bin.x0 - 0.03, 1.55, 1.7, 0.28, s * 1.4));
    p.add("amber", box(bin.x1 - 0.1, bin.x1 + 0.02, 3.2, 3.3, 0.06, s * (bin.half + 0.06)));
  }
  const smv = new THREE.Shape([new THREE.Vector2(-0.18, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0, 0.31)]);
  p.add("orange", new THREE.ExtrudeGeometry(smv, { depth: 0.01, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(bin.x0 - 0.04, 2.0, 0));
  return { parts: p.build(), lug: crawlerLug(cart.trackW), fill: cartFillGeometries() };
}

/** The folding upper auger tube, about its pivot: along +z (folded it lies across the bin's front, pointing right). */
export function cartAugerGeometry() {
  return realize("cartAuger", cartAugerGeometryBuilt());
}

function cartAugerGeometryBuilt() {
  const p = new Parts<Finish>();
  const { len, r } = cart.auger;
  p.add("paint", tube(V(0, 0, 0.1), V(0, 0, len), r, 16));
  for (let z = 0.8; z < len - 0.2; z += 1.2) p.add("chassis", tube(V(0, 0, z), V(0, 0, z + 0.07), r + 0.025, 16));
  p.add("chassis", new THREE.SphereGeometry(r + 0.05, 14, 10));
  return p.build();
}

/** The spout at the auger's end: a short downturn and its rubber sock, hanging straight down from the origin. */
export function cartSpoutGeometry() {
  return realize("cartSpout", cartSpoutGeometryBuilt());
}

function cartSpoutGeometryBuilt() {
  const p = new Parts<Finish>();
  p.add("chassis", tube(V(0, 0.05, 0), V(0, -0.25, 0), cart.auger.r * 0.95, 14));
  p.add("rubber", tube(V(0, -0.25, 0), V(0, -0.45, 0), cart.auger.r * 0.9, 12, cart.auger.r));
  return p.build();
}
