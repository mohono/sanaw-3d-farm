import * as THREE from "three";
import { realize } from "../real/realize";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { beam, box, drum, Parts, plain, prism, slab, tube, V } from "../kit/geo";
import { crawlerBelt, crawlerLug, lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";

// A modern class-9 combine harvester in the farm's own livery, modelled to the envelope of the
// big machines of its class (about 9.1 m long without the header, 3.9 m high, 3.53 m between the
// front tracks and the steering rear wheels) with a 12.2 m draper header. Local frame: origin on
// the ground under the front (drive) axle, x forward, y up, z across, so the left side is −z.
// The static body is merged per finish; everything that moves is returned separately, in its own
// local frame, with the point it hangs from.

export const combine = {
  wheelbase: 3.55,
  /** front crawler tracks: idler centres apart, idler radius, belt width, centre-line offset */
  track: { len: 2.1, r: 0.5, w: 0.76, z: 1.47 },
  rearWheel: { r: 0.82, w: 0.68, z: 1.36 },
  header: { width: 12.2, cutX: 4.95 },
  /** reel centre and radius (6 bats) */
  reel: { x: 4.4, y: 1.28, r: 0.55 },
  /** unload auger: turret pivot (rear-left of the tank), tube length and radius; stowed and unloading yaw */
  auger: { x: -3.0, y: 3.62, z: -1.32, len: 7.9, r: 0.21, stowed: 0.07, out: 1.62 },
  /** spreader discs under the chopper */
  discs: { x: -5.5, y: 0.66, z: 0.47, r: 0.42 },
  screen: { x: -4.05, y: 3.86, r: 0.72 },
  /** tank interior, for the grain heap */
  tank: { x0: -2.75, x1: -0.15, z: 1.42, floor: 3.05, top: 3.78 },
  beacons: [
    [0.2, 4.02, -0.95],
    [0.2, 4.02, 0.95],
  ] as [number, number, number][],
};

type P = Parts<Finish>;

/** A handrail along a polyline at height h above its points, with posts every ~0.8 m. */
function rail(p: P, pts: THREE.Vector3[], h: number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    p.add("steel", tube(a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.022, 6));
    p.add("steel", tube(a.clone().setY(a.y + h * 0.55), b.clone().setY(b.y + h * 0.55), 0.016, 6));
    const n = Math.max(1, Math.round(a.distanceTo(b) / 0.8));
    for (let k = 0; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      p.add("steel", tube(q, q.clone().setY(q.y + h), 0.02, 6));
    }
  }
}

/** Louvred grille: horizontal slats over a dark recess, on a side panel facing ±z. */
function louvres(p: P, x0: number, x1: number, y0: number, y1: number, z: number, side: number) {
  p.add("black", box(x0, x1, y0, y1, 0.02, z));
  for (let y = y0 + 0.05; y < y1 - 0.02; y += 0.075) p.add("chassis", box(x0 + 0.02, x1 - 0.02, y, y + 0.03, 0.05, z + side * 0.025));
}

function body(p: P) {
  const { track, rearWheel, wheelbase } = combine;
  // --- chassis and the separator housing ---
  p.add("chassis", box(-4.7, 1.15, 0.55, 0.98, 2.1)); // main frame
  p.add("chassis", box(-0.38, 0.38, 0.42, 0.92, track.z * 2 - 0.2)); // front drive axle housing
  p.add("chassis", box(-wheelbase - 0.18, -wheelbase + 0.18, 0.62, 0.86, rearWheel.z * 2 - 0.5)); // steering axle
  // separator housing: chamfered along its top, a graphite skirt along its foot
  p.add("paint", slab([[-1.13, 0.98], [1.13, 0.98], [1.13, 2.88], [0.96, 3.06], [-0.96, 3.06], [-1.13, 2.88]], -5.15, 1.0));
  p.add("chassis", box(-5.1, 0.96, 0.98, 1.24, 2.3));
  // side panels: seams, hatches, the stone-trap door, the sieve access
  for (const s of [-1, 1]) {
    const z = s * 1.135;
    for (const x of [-4.1, -2.9, -1.6, -0.35]) p.add("black", box(x, x + 0.025, 1.05, 3.0, 0.012, z));
    p.add("paint", box(-2.75, -1.75, 1.25, 2.3, 0.03, z + s * 0.018)); // access door
    p.add("chassis", box(-1.95, -1.82, 1.7, 1.86, 0.05, z + s * 0.04)); // its handle
    p.add("accent", box(-5.1, 0.95, 2.62, 2.74, 0.02, z + s * 0.012)); // the teal stripe
    p.add("accent", box(-5.1, 0.95, 2.78, 2.81, 0.02, z + s * 0.012));
    louvres(p, -4.85, -3.5, 1.2, 2.4, z, s); // engine-bay air
    // steps and a ladder up to the engine deck on the right
    if (s > 0) for (let k = 0; k < 6; k++) p.add("steel", box(-5.0, -4.6, 1.05 + k * 0.42, 1.08 + k * 0.42, 0.18, z + 0.1));
  }
  // the grain tank: wider than the body, its rim and the extension walls, open lids
  const t = combine.tank;
  p.add("paint", box(t.x0 - 0.1, t.x1 + 0.1, 2.98, 3.06, t.z * 2 + 0.16)); // its base on the housing
  p.add("chassis", box(t.x0 - 0.12, t.x1 + 0.12, t.top - 0.06, t.top, 0.1, -t.z)); // rims along the tops of the walls
  p.add("chassis", box(t.x0 - 0.12, t.x1 + 0.12, t.top - 0.06, t.top, 0.1, t.z));
  for (const s of [-1, 1]) {
    // walls (so the open tank has thickness) and the lids folded out like wings
    p.add("paint", box(t.x0, t.x1, 3.05, t.top, 0.06, s * t.z));
    for (const [x0, x1] of [[t.x0, (t.x0 + t.x1) / 2 - 0.03], [(t.x0 + t.x1) / 2 + 0.03, t.x1]]) {
      const lid = box(x0, x1, -0.02, 0.02, 0.62, 0.31);
      // hinged at the top of the wall, folded up and out so it walls in the heaped grain
      lid.rotateX(-Math.PI / 2 + s * 0.55).translate(0, t.top + 0.02, s * (t.z + 0.04));
      p.add("paint", lid);
    }
  }
  p.add("paint", box(t.x0, t.x0 + 0.06, 3.05, t.top, t.z * 2));
  p.add("paint", box(t.x1 - 0.06, t.x1, 3.05, t.top, t.z * 2));
  p.add("black", box(t.x0 + 0.06, t.x1 - 0.06, 3.0, 3.06, t.z * 2 - 0.1)); // floor
  // the tank's rear corner carries the auger turret
  const a = combine.auger;
  p.add("chassis", tube(V(a.x, 2.4, a.z), V(a.x, a.y - 0.2, a.z), 0.26, 14));
  p.add("chassis", box(a.x - 0.3, a.x + 0.3, 2.3, 2.45, 0.6, a.z));
  // a cradle on the platform the stowed tube rests in
  p.add("steel", tube(V(1.05, 2.25, -1.5), V(1.05, 3.35, -1.62), 0.04, 8));
  p.add("steel", box(0.9, 1.2, 3.33, 3.4, 0.5, -1.65));

  // --- engine compartment: rotary screen, exhaust, air pre-cleaner ---
  p.add("paint", slab([[-1.1, 3.04], [1.1, 3.04], [1.1, 3.55], [0.9, 3.75], [-0.9, 3.75], [-1.1, 3.55]], -5.2, -2.85));
  p.add("chassis", box(-5.2, -2.85, 3.04, 3.1, 2.24));
  p.add("chassis", new THREE.CylinderGeometry(combine.screen.r + 0.1, combine.screen.r + 0.14, 0.14, 32).translate(combine.screen.x, combine.screen.y - 0.08, 0)); // the screen's housing
  const exh = V(-3.25, 3.7, 0.78);
  p.add("steel", tube(exh, exh.clone().setY(4.3), 0.09, 12));
  p.add("black", tube(exh.clone().setY(4.3), exh.clone().setY(4.38), 0.11, 12));
  const air = V(-3.25, 3.7, -0.7);
  p.add("chassis", tube(air, air.clone().setY(4.05), 0.2, 16));
  p.add("black", tube(air.clone().setY(4.05), air.clone().setY(4.12), 0.24, 16));
  // engine-deck railing
  rail(p, [V(-5.1, 3.74, 1.05), V(-3.0, 3.74, 1.05)], 0.95);

  // --- rear: chopper, reflectors, lights, the slow-vehicle sign, number plate ---
  p.add("chassis", prism([[-5.75, 0.72], [-5.0, 0.72], [-5.0, 1.72], [-5.45, 1.62]], 1.9));
  p.add("black", box(-5.78, -5.74, 0.8, 1.55, 1.7)); // its open mouth
  p.add("chassis", box(-5.6, -5.2, 0.6, 0.72, 1.5)); // spreader deck
  for (const s of [-1, 1]) {
    p.add("tail", box(-5.2, -5.15, 2.6, 2.75, 0.22, s * 0.95));
    p.add("orange", box(-5.2, -5.15, 2.4, 2.5, 0.12, s * 0.95));
    p.add("lamp", box(-5.22, -5.16, 3.3, 3.42, 0.3, s * 0.7));
  }
  const smv = new THREE.Shape([new THREE.Vector2(-0.18, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0, 0.31)]);
  p.add("orange", new THREE.ExtrudeGeometry(smv, { depth: 0.01, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(-5.17, 1.9, 0));
  p.add("decal", box(-5.17, -5.16, 1.4, 1.52, 0.52, 0)); // number plate
  p.add("black", box(-5.175, -5.165, 1.44, 1.48, 0.4, 0));
  // a fire extinguisher by the cab steps
  p.add("tail", tube(V(-0.1, 2.27, -1.28), V(-0.1, 2.75, -1.28), 0.075, 10));
}

function runningGear(p: P) {
  const { track, rearWheel, wheelbase } = combine;
  for (const s of [-1, 1]) {
    const z = s * track.z;
    // track unit: frame, idlers, mid rollers, the drive wheel up top, the belt
    p.add("chassis", box(-track.len / 2, track.len / 2, track.r - 0.12, track.r + 0.12, track.w * 0.45, z));
    for (const x of [-track.len / 2, track.len / 2]) p.add("chassis", drum(x, track.r, z, track.r - 0.06, track.w * 0.55, 24));
    for (const x of [-0.5, 0, 0.5]) p.add("chassis", drum(x, 0.24, z, 0.17, track.w * 0.6, 16));
    p.add("rubber", crawlerBelt(track.len, track.r, track.w).translate(0, 0, z));
    // a curved mudguard over the front idler
    const arc: [number, number][] = [];
    for (let k = 0; k <= 10; k++) {
      const a = 0.25 + (k / 10) * 1.55;
      arc.push([track.len / 2 + Math.cos(a) * (track.r + 0.2), track.r + Math.sin(a) * (track.r + 0.2)]);
    }
    for (let k = 10; k >= 0; k--) {
      const a = 0.25 + (k / 10) * 1.55;
      arc.push([track.len / 2 + Math.cos(a) * (track.r + 0.15), track.r + Math.sin(a) * (track.r + 0.15)]);
    }
    p.add("chassis", prism(arc, track.w + 0.1, z, 0));
    // rear steering knuckle
    p.add("chassis", box(-wheelbase - 0.15, -wheelbase + 0.15, 0.55, 0.95, 0.25, s * (rearWheel.z - rearWheel.w / 2 - 0.15)));
  }
}

function feederAndCab(p: P) {
  // feeder house from the body down to the header, with its lift cylinders and hoses
  p.add("paint", prism([[0.95, 1.02], [3.5, 0.34], [3.5, 1.14], [0.95, 2.08]], 1.5));
  p.add("chassis", prism([[1.0, 0.98], [3.45, 0.3], [3.45, 0.42], [1.0, 1.1]], 1.56, 0, 0.01));
  for (const s of [-1, 1]) {
    p.add("chassis", tube(V(0.55, 0.78, s * 0.62), V(1.9, 0.86, s * 0.62), 0.07, 10));
    p.add("steel", tube(V(1.9, 0.86, s * 0.62), V(2.7, 0.92, s * 0.62), 0.04, 8));
    p.add("black", tube(V(1.1, 2.0, s * 0.55), V(3.4, 1.15, s * 0.55), 0.018, 6));
  }
  // cab: base, glass, pillars, roof with visor lights, GNSS dome, beacons, mirrors, wipers
  const cz = 0;
  p.add("paint", box(-0.05, 2.15, 2.05, 2.45, 2.02, cz));
  p.add("glass", prism([[0.05, 2.45], [2.12, 2.45], [1.88, 3.72], [0.05, 3.72]], 1.96, cz, 0.02));
  for (const s of [-1, 1]) {
    p.add("chassis", tube(V(2.12, 2.45, cz + s * 0.98), V(1.88, 3.72, cz + s * 0.98), 0.045, 8));
    p.add("chassis", tube(V(0.05, 2.45, cz + s * 0.98), V(0.05, 3.72, cz + s * 0.98), 0.045, 8));
    p.add("chassis", tube(V(1.0, 2.45, cz + s * 0.98), V(1.0, 3.72, cz + s * 0.98), 0.03, 8));
    // mirrors on their arms
    p.add("chassis", tube(V(1.95, 3.35, cz + s * 0.98), V(2.05, 3.3, cz + s * 1.6), 0.025, 6));
    p.add("chassis", box(1.95, 2.08, 2.95, 3.4, 0.28, cz + s * 1.62));
    p.add("glass", box(1.94, 1.96, 2.98, 3.37, 0.24, cz + s * 1.62));
    // headlights low on the cab front
    p.add("lamp", box(2.13, 2.17, 2.22, 2.36, 0.32, cz + s * 0.7));
    p.add("amber", box(2.1, 2.16, 2.12, 2.2, 0.12, cz + s * 0.95));
  }
  p.add("roof", box(-0.15, 2.3, 3.72, 3.9, 2.24, cz));
  p.add("roof", prism([[1.9, 3.74], [2.42, 3.8], [2.42, 3.9], [1.9, 3.9]], 2.2, cz, 0.01)); // visor
  for (let k = 0; k < 6; k++) p.add("lamp", box(2.36, 2.43, 3.8, 3.88, 0.22, cz - 0.9 + k * 0.36));
  p.add("roof", new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0.6, 3.9, cz));
  p.add("black", tube(V(0.3, 3.9, cz + 0.6), V(0.3, 4.25, cz + 0.6), 0.008, 4));
  for (const [x, y, z] of combine.beacons) p.add("chassis", tube(V(x, 3.9, z), V(x, y - 0.1, z), 0.06, 10));
  p.add("black", tube(V(2.0, 3.1, cz - 0.4), V(2.08, 2.55, cz - 0.1), 0.01, 4)); // wiper
  // operator platform, its rail, and the ladder down in front of the left track
  p.add("chassis", box(-0.5, 2.2, 2.15, 2.24, 0.42, -1.22));
  rail(p, [V(-0.45, 2.24, -1.42), V(2.15, 2.24, -1.42)], 0.98);
  const top = V(1.85, 2.2, 0), bottom = V(2.32, 0.42, 0);
  for (const z of [-1.18, -1.58]) p.add("steel", tube(top.clone().setZ(z), bottom.clone().setZ(z), 0.03, 6));
  for (let k = 0; k <= 6; k++) {
    const q = bottom.clone().lerp(top, k / 6);
    p.add("steel", box(q.x - 0.1, q.x + 0.1, q.y - 0.02, q.y + 0.02, 0.4, -1.38));
  }
}

/** The 12.2 m draper header: frame, deck, belts with slats, knife guards, end dividers, gauge wheels. */
function header(p: P) {
  const { width: W, cutX } = combine.header;
  const half = W / 2;
  p.add("chassis", box(3.3, 3.62, 0.32, 1.3, W)); // back wall
  p.add("paint", box(3.25, 3.6, 1.3, 1.46, W)); // top beam
  p.add("accent", box(3.27, 3.62, 1.36, 1.41, W + 0.02));
  p.add("chassis", box(3.55, cutX, 0.1, 0.17, W)); // deck
  // draper belts: two side belts running in to the centre, the feed belt across the middle
  for (const s of [-1, 1]) {
    p.add("black", box(3.62, cutX - 0.12, 0.17, 0.205, half - 1.0, s * (0.95 + (half - 1.0) / 2)));
    for (let z = 1.1; z < half - 0.1; z += 0.42) p.add("steel", box(3.64, cutX - 0.14, 0.2, 0.225, 0.04, s * z));
  }
  p.add("black", box(3.62, cutX - 0.12, 0.16, 0.19, 1.85));
  // cutterbar with its knife guards
  p.add("steel", box(cutX - 0.06, cutX + 0.04, 0.1, 0.15, W));
  for (let z = -half + 0.05; z < half; z += 0.152) p.add("steel", prism([[cutX, 0.1], [cutX + 0.13, 0.12], [cutX, 0.15]], 0.035, z, 0));
  // skid shoes underneath
  for (let z = -half + 1; z < half; z += 2.4) p.add("chassis", box(3.7, cutX - 0.1, 0.02, 0.1, 0.18, z));
  // the ends: side sheets, pointed crop dividers with their rods, gauge wheels behind
  for (const s of [-1, 1]) {
    const z = s * (half + 0.04);
    p.add("paint", prism([[3.25, 0.1], [cutX, 0.1], [cutX + 0.55, 0.28], [4.65, 0.98], [3.25, 1.5]], 0.08, z, 0.01));
    p.add("paint", prism([[cutX - 0.2, 0.1], [cutX + 0.75, 0.2], [cutX - 0.2, 0.55]], 0.32, z - s * 0.05, 0.02));
    p.add("steel", tube(V(cutX + 0.1, 0.5, z), V(cutX + 0.95, 1.05, z - s * 0.15), 0.018, 6));
    p.add("orange", box(3.24, 3.26, 0.9, 1.15, 0.12, z));
    p.add("chassis", tube(V(3.3, 0.45, s * (half - 0.6)), V(3.0, 0.28, s * (half - 0.6)), 0.04, 8));
    p.add("rubber", drum(2.95, 0.24, s * (half - 0.6), 0.24, 0.16, 16));
  }
  // reel support arms (one each end, one each side of the feeder) with their lift cylinders
  const { x: rx, y: ry } = combine.reel;
  for (const z of [-half + 0.2, -0.95, 0.95, half - 0.2]) {
    p.add("chassis", beam(V(3.42, 1.45, z), V(rx, ry, z), 0.09, 0.12));
    p.add("chassis", tube(V(3.45, 0.95, z + 0.08), V(3.95, 1.36, z + 0.08), 0.04, 8));
  }
}

/** The reel, about its own centre, axle along z: centre tube, spiders, six bats with tines. */
export function reelGeometry() {
  return realize("combineReel", reelGeometryBuilt());
}

function reelGeometryBuilt(): Map<Finish, THREE.BufferGeometry>  {
  const p = new Parts<Finish>();
  const half = combine.header.width / 2 - 0.25, r = combine.reel.r;
  p.add("chassis", tube(V(0, 0, -half), V(0, 0, half), 0.085, 12));
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const bx = Math.cos(a) * r, by = Math.sin(a) * r;
    p.add("paint", tube(V(bx, by, -half), V(bx, by, half), 0.035, 8));
    for (const z of [-half + 0.1, -half / 2, 0, half / 2, half - 0.1]) p.add("chassis", tube(V(0, 0, z), V(bx, by, z), 0.022, 6));
    // tines: plastic fingers along the bat, angled down and back as the cam holds them
    for (let z = -half + 0.08; z < half; z += 0.15) {
      const tip = V(bx + Math.cos(a - 0.35) * 0.24, by + Math.sin(a - 0.35) * 0.24, z);
      p.add("black", tube(V(bx, by, z), tip, 0.009, 4, 0.006));
    }
  }
  return p.build();
}

/** The unload auger about its turret pivot: tube along +x, elbow, the spout pointing down at the end. */
export function augerGeometry() {
  return realize("combineAuger", augerGeometryBuilt());
}

function augerGeometryBuilt(): Map<Finish, THREE.BufferGeometry>  {
  const p = new Parts<Finish>();
  const { len, r } = combine.auger;
  p.add("paint", tube(V(0, 0, 0), V(len, 0.35, 0), r, 16));
  for (let x = 1; x < len - 0.3; x += 1.6) p.add("chassis", tube(V(x, x * (0.35 / len), 0), V(x + 0.08, (x + 0.08) * (0.35 / len), 0), r + 0.025, 16));
  p.add("chassis", new THREE.SphereGeometry(r + 0.04, 14, 10).translate(0, 0, 0)); // elbow
  // spout: a short downturn with a rubber flap, a camera bracket and a light
  p.add("chassis", tube(V(len, 0.35, 0), V(len + 0.12, -0.15, 0), r * 0.9, 14, r * 1.05));
  p.add("rubber", tube(V(len + 0.12, -0.15, 0), V(len + 0.16, -0.38, 0), r * 0.95, 12, r * 1.08));
  p.add("lamp", box(len - 0.5, len - 0.38, 0.55, 0.65, 0.16, 0));
  return p.build();
}

/** One spreader disc with its paddles, horizontal, about its centre. */
export function discGeometry() {
  return realize("combineDisc", discGeometryBuilt());
}

function discGeometryBuilt() {
  const r = combine.discs.r;
  const parts = [plain(new THREE.CylinderGeometry(r, r, 0.03, 20))];
  for (let k = 0; k < 4; k++) parts.push(plain(new THREE.BoxGeometry(r * 0.9, 0.12, 0.03).translate(r * 0.45, 0.06, 0).rotateY((k / 4) * Math.PI * 2)));
  return mergeGeometries(parts);
}

/** The rotary radiator screen: a horizontal perforated disc with radial ribs, about its centre. */
export function screenGeometry() {
  return realize("combineScreen", screenGeometryBuilt());
}

function screenGeometryBuilt() {
  const r = combine.screen.r;
  const parts = [plain(new THREE.CylinderGeometry(r, r, 0.04, 32))];
  for (let k = 0; k < 8; k++) parts.push(plain(new THREE.BoxGeometry(r * 0.95, 0.06, 0.05).translate(r * 0.48, 0.04, 0).rotateY((k / 8) * Math.PI * 2)));
  parts.push(plain(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12).translate(0, 0.05, 0)));
  return mergeGeometries(parts);
}

export function buildCombine() {
  return realize("combine", buildCombineBuilt());
}

function buildCombineBuilt() {
  const p = new Parts<Finish>();
  body(p);
  runningGear(p);
  feederAndCab(p);
  header(p);
  const parts = p.build();
  const rear = lugTyre(combine.rearWheel.r, combine.rearWheel.w, 20, 0.62);
  const front = { lug: crawlerLug(combine.track.w) };
  return { parts, reel: reelGeometry(), auger: augerGeometry(), disc: discGeometry(), screen: screenGeometry(), rear, front };
}
