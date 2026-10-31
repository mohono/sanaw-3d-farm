import * as THREE from "three";
import { beam, box, drum, Parts, prism, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";

// The implements parked in the machinery shed at harvest time, in the fleet's livery: a
// self-propelled sprayer with its 36 m boom folded, an air seeder (air cart and folded drill)
// and a folding disc harrow; and on its trailer by the shed the corn header the combine
// will wear for the maize. Local frames: x forward, y up, z across, on the ground.

type P = Parts<Finish>;

function tyre(p: P, x: number, z: number, r: number, w: number, lugs = 22) {
  const t = lugTyre(r, w, lugs, 0.6);
  p.add("rubber", t.tyre.clone().translate(x, r, z));
  p.add("rim", t.rim.clone().translate(x, r, z));
}

/** One folded boom side: a lattice truss lying along the machine, nozzles hanging under it. */
function boomSide(p: P, z: number, x0: number, x1: number, y0: number, h: number) {
  const top = (x: number) => V(x, y0 + h, z), bot = (x: number) => V(x, y0, z);
  p.add("chassis", tube(top(x0), top(x1), 0.05, 6), tube(bot(x0), bot(x1), 0.05, 6));
  for (let x = x0; x < x1 - 0.1; x += 1.0) {
    p.add("chassis", tube(bot(x), top(x), 0.025, 4), tube(bot(x), top(Math.min(x1, x + 1.0)), 0.02, 4));
    p.add("black", box(x - 0.03, x + 0.03, y0 - 0.25, y0, 0.05, z)); // nozzle body
  }
  // the second fold lies just inside the first
  p.add("chassis", tube(V(x0 + 0.5, y0 + h * 0.5, z - Math.sign(z) * 0.35), V(x1 - 0.5, y0 + h * 0.5, z - Math.sign(z) * 0.35), 0.04, 6));
}

export function sprayer() {
  const p = new Parts<Finish>();
  const half = 1.55, yF = 1.85;
  for (const x of [1.9, -1.9]) for (const s of [-1, 1]) {
    tyre(p, x, s * half, 0.95, 0.38, 24);
    p.add("chassis", box(x - 0.15, x + 0.15, 0.95, yF, 0.2, s * (half - 0.35))); // the strut down to each wheel
  }
  p.add("chassis", box(-2.9, 3.0, yF, yF + 0.4, 1.1)); // frame
  // cab up front, the tank amidships, the engine under its hood at the back
  p.add("paint", box(1.9, 3.2, yF + 0.4, yF + 0.75, 1.9));
  p.add("glass", prism([[1.95, yF + 0.75], [3.15, yF + 0.75], [3.05, yF + 2.0], [1.95, yF + 2.0]], 1.85, 0, 0.02));
  p.add("roof", box(1.85, 3.25, yF + 2.0, yF + 2.18, 2.0));
  p.add("paint", new THREE.SphereGeometry(1, 20, 12).scale(1.5, 0.85, 0.95).translate(0.0, yF + 1.25, 0));
  p.add("chassis", tube(V(0, yF + 2.05, 0), V(0, yF + 2.2, 0), 0.25, 12)); // the tank lid
  p.add("paint", box(-2.85, -1.4, yF + 0.4, yF + 1.45, 1.6));
  p.add("accent", box(-2.85, -1.4, yF + 1.2, yF + 1.28, 1.62));
  p.add("steel", tube(V(-1.7, yF + 1.45, 0.5), V(-1.7, yF + 2.3, 0.5), 0.06, 8)); // exhaust
  // the boom folded back along both sides, on its cradle at the front
  for (const s of [-1, 1]) boomSide(p, s * 1.85, -3.6, 4.6, yF - 0.25, 1.0);
  p.add("chassis", box(3.6, 4.0, yF - 0.3, yF + 1.0, 3.6));
  p.add("amber", box(2.4, 2.6, yF + 2.18, yF + 2.32, 0.2));
  return p;
}

/** The air cart: two tanks over a hopper frame on two axles, and the folded drill hitched ahead of it. */
export function airSeeder() {
  const p = new Parts<Finish>();
  for (const x of [1.2, -1.6]) for (const s of [-1, 1]) tyre(p, x, s * 1.45, 0.82, 0.55, 20);
  p.add("chassis", box(-2.6, 2.6, 0.95, 1.3, 2.2));
  p.add("paint", prism([[-2.5, 1.6], [2.5, 1.6], [2.5, 3.6], [-2.5, 3.6]], 2.9, 0, 0.04));
  p.add("paint", prism([[-2.2, 1.3], [2.2, 1.3], [2.5, 1.6], [-2.5, 1.6]], 2.4, 0, 0.02));
  p.add("accent", box(-2.52, 2.52, 3.2, 3.3, 2.92));
  for (const x of [-1.2, 1.2]) p.add("chassis", tube(V(x, 3.6, 0), V(x, 3.75, 0), 0.35, 12)); // lids
  p.add("chassis", tube(V(1.8, 2.0, 1.47), V(1.8, 3.6, 1.47), 0.04, 6)); // ladder rail
  // the fan and the primary air hoses forward to the drill
  p.add("chassis", drum(-2.8, 1.6, 0.6, 0.45, 0.4));
  for (const z of [-0.4, 0, 0.4]) p.add("black", tube(V(-2.6, 1.4, z), V(4.0, 1.4, z * 2), 0.07, 8));
  // the drill: a toolbar with openers, its wings folded up on their hinges
  p.add("chassis", box(4.0, 4.4, 0.7, 1.0, 4.6));
  for (let z = -2.1; z <= 2.1; z += 0.3) p.add("steel", drum(4.6, 0.3, z, 0.25, 0.04, 14));
  for (const s of [-1, 1]) {
    p.add("chassis", box(4.0, 4.4, 1.0, 5.0, 0.3, s * 2.2));
    for (let y = 1.3; y < 4.9; y += 0.3) p.add("steel", drum(4.6, y, s * 2.4, 0.25, 0.04, 14));
  }
  p.add("chassis", beam(V(4.4, 0.85, 0), V(6.6, 0.6, 0), 0.18)); // hitch tongue
  return p;
}

/** A folding disc harrow: two gangs of discs in the middle, the wings folded up either side. */
export function discHarrow() {
  const p = new Parts<Finish>();
  p.add("chassis", box(-2.0, 2.0, 0.9, 1.15, 4.0));
  p.add("paint", box(-1.95, 1.95, 1.15, 1.3, 3.9));
  for (const x of [-1.0, 0.9])
    for (let z = -1.8; z <= 1.8; z += 0.23) {
      const d = drum(x, 0.33, z, 0.3, 0.03, 16);
      d.rotateY(x > 0 ? 0.25 : -0.25);
      p.add("steel", d);
    }
  for (const s of [-1, 1]) {
    p.add("paint", box(-1.9, 1.9, 1.1, 4.4, 0.25, s * 2.15));
    for (let y = 1.4; y < 4.3; y += 0.23) for (const x of [-0.9, 0.9]) p.add("steel", drum(x, y, s * 2.4, 0.3, 0.03, 16).rotateZ(Math.PI / 2).translate(0, 0, 0));
  }
  for (const s of [-1, 1]) tyre(p, 0, s * 1.2, 0.45, 0.3, 16);
  p.add("chassis", beam(V(2.0, 1.0, 0), V(4.2, 0.6, 0), 0.16));
  return p;
}

/** The header trailer with the eight-row corn header on it, its snouts pointing back over the trailer's tail. */
export function cornHeaderOnTrailer() {
  const p = new Parts<Finish>();
  // trailer: a long low frame on two axles, a drawbar at the front
  p.add("chassis", box(-4.8, 3.6, 0.55, 0.75, 1.6));
  for (const x of [-3.2, 1.8]) for (const s of [-1, 1]) {
    p.add("rubber", drum(x, 0.38, s * 0.95, 0.38, 0.22, 16));
    p.add("rim", drum(x, 0.38, s * 1.07, 0.2, 0.02, 12));
  }
  p.add("chassis", beam(V(3.6, 0.65, 0), V(6.0, 0.55, 0), 0.14));
  for (const x of [-4.2, 2.8]) p.add("chassis", box(x - 0.15, x + 0.15, 0.75, 1.2, 1.6)); // cradles
  // the header lies along the trailer: its width runs along x
  const W = 6.1;
  p.add("paint", box(-W / 2 - 0.3, W / 2 - 0.3, 1.2, 2.2, 1.2, -0.35)); // the back and the auger trough
  p.add("chassis", box(-W / 2 - 0.3, W / 2 - 0.3, 1.2, 1.32, 2.4, 0.25)); // the deck under the row units
  for (let k = 0; k <= 8; k++) {
    const x = -W / 2 - 0.3 + k * (W / 8);
    // a snout: a long pointed divider over each gap between rows
    const s = new THREE.ConeGeometry(0.2, 1.5, 6).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(x, 1.42, 1.45);
    p.add("paint", s);
    p.add("paint", box(x - 0.2, x + 0.2, 1.3, 1.55, 0.9, 0.3));
  }
  p.add("accent", box(-W / 2 - 0.3, W / 2 - 0.3, 1.95, 2.05, 0.02, -0.96));
  return p;
}
