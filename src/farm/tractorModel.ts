import * as THREE from "three";
import { realize } from "../real/realize";
import { beam, box, drum, Parts, prism, slab, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";

// A medium row-crop tractor (about 180 hp class: 4.9 m long, 3.0 m to the cab roof) in the
// fleet's livery, front-wheel assist, big lugged rear tyres, the cab set back over the rear
// axle, a drawbar and a three-point hitch behind. Local frame: origin on the ground under the
// rear axle, x forward, y up, z across. Its wheels are returned separately so they can turn.

export const rowTractor = {
  wheelbase: 2.9,
  rear: { r: 0.95, w: 0.6, z: 0.98 },
  front: { r: 0.62, w: 0.42, z: 0.92 },
  /** drawbar pin behind the rear axle */
  hitchX: -1.25,
  beacon: [0.15, 3.12, 0.55] as [number, number, number],
};

export function buildRowTractor() {
  return realize("rowTractor", buildRowTractorBuilt());
}

function buildRowTractorBuilt() {
  const p = new Parts<Finish>();
  const { wheelbase: L, rear, front, hitchX } = rowTractor;
  // frame and front axle
  p.add("chassis", box(-0.9, L + 0.75, 0.55, 1.0, 0.75));
  p.add("chassis", box(L - 0.2, L + 0.2, 0.45, 0.7, front.z * 2 - 0.35));
  // the hood: tapering toward the nose, with its grille, lights and louvres
  p.add("paint", slab([[-0.5, 1.0], [0.5, 1.0], [0.5, 1.75], [0.36, 1.9], [-0.36, 1.9], [-0.5, 1.75]], 0.7, L + 0.75));
  p.add("black", box(L + 0.73, L + 0.8, 1.05, 1.8, 0.78));
  for (let y = 1.1; y < 1.78; y += 0.08) p.add("chassis", box(L + 0.78, L + 0.83, y, y + 0.03, 0.74));
  for (const s of [-1, 1]) {
    p.add("lamp", box(L + 0.62, L + 0.78, 1.55, 1.68, 0.16, s * 0.36));
    p.add("accent", box(0.8, L + 0.7, 1.58, 1.64, 0.02, s * 0.505));
    for (let x = 1.3; x < L + 0.4; x += 0.22) p.add("black", box(x, x + 0.12, 1.12, 1.45, 0.02, s * 0.5));
  }
  p.add("chassis", box(L + 0.8, L + 1.05, 0.45, 0.95, 0.9)); // front weight carrier
  for (let k = 0; k < 5; k++) p.add("chassis", box(L + 1.05, L + 1.25, 0.5 + k * 0.09, 0.57 + k * 0.09, 1.0));
  p.add("steel", tube(V(1.05, 1.9, 0.32), V(1.05, 2.95, 0.32), 0.06, 10)); // exhaust
  p.add("black", tube(V(1.05, 2.95, 0.32), V(1.06, 3.02, 0.32), 0.07, 10));
  p.add("chassis", tube(V(1.05, 1.9, -0.32), V(1.05, 2.45, -0.32), 0.12, 12)); // air pre-cleaner
  // the cab over the rear axle: glass, pillars, white roof with lamps, mirrors
  p.add("paint", box(-0.85, 0.85, 1.0, 1.35, 1.25));
  p.add("glass", prism([[-0.8, 1.35], [0.82, 1.35], [0.72, 2.9], [-0.75, 2.9]], 1.55, 0, 0.02));
  for (const s of [-1, 1]) {
    for (const [a, b] of [[V(0.82, 1.35, s * 0.77), V(0.72, 2.9, s * 0.77)], [V(-0.8, 1.35, s * 0.77), V(-0.75, 2.9, s * 0.77)]] as const) p.add("chassis", tube(a, b, 0.035, 8));
    p.add("chassis", tube(V(0.6, 2.6, s * 0.77), V(0.75, 2.55, s * 1.2), 0.02, 6));
    p.add("chassis", box(0.68, 0.8, 2.15, 2.55, 0.2, s * 1.22));
  }
  p.add("roof", box(-0.95, 0.95, 2.9, 3.06, 1.75));
  for (const s of [-1, 1]) {
    p.add("lamp", box(0.9, 0.97, 2.92, 3.02, 0.22, s * 0.5));
    p.add("lamp", box(-0.97, -0.9, 2.92, 3.02, 0.22, s * 0.5));
  }
  p.add("chassis", tube(V(...rowTractor.beacon).setY(3.06), V(...rowTractor.beacon).setY(3.1), 0.05, 8));
  // rear fenders over the big tyres, with the tail lights; steps to the cab
  for (const s of [-1, 1]) {
    const arc: [number, number][] = [];
    for (let k = 0; k <= 12; k++) {
      const a = 0.15 + (k / 12) * (Math.PI - 0.3);
      arc.push([Math.cos(a) * (rear.r + 0.12), rear.r + Math.sin(a) * (rear.r + 0.12)]);
    }
    for (let k = 12; k >= 0; k--) {
      const a = 0.15 + (k / 12) * (Math.PI - 0.3);
      arc.push([Math.cos(a) * (rear.r + 0.06), rear.r + Math.sin(a) * (rear.r + 0.06)]);
    }
    p.add("paint", prism(arc, rear.w + 0.12, s * rear.z, 0));
    p.add("tail", box(-0.98, -0.94, 1.6, 1.72, 0.14, s * (rear.z + 0.15)));
    p.add("amber", box(-0.98, -0.94, 1.75, 1.83, 0.1, s * (rear.z + 0.15)));
    for (let k = 0; k < 3; k++) p.add("steel", box(0.1, 0.45, 0.5 + k * 0.3, 0.53 + k * 0.3, 0.25, s * 0.68));
  }
  // drawbar and the three-point hitch (raised), the PTO stub
  p.add("chassis", box(hitchX - 0.1, -0.6, 0.48, 0.6, 0.3));
  p.add("steel", tube(V(hitchX, 0.4, 0), V(hitchX, 0.72, 0), 0.035, 8));
  for (const s of [-1, 1]) p.add("chassis", beam(V(-0.75, 0.75, s * 0.42), V(-1.45, 0.95, s * 0.4), 0.08));
  p.add("chassis", beam(V(-0.8, 1.25, 0), V(-1.4, 1.2, 0), 0.07));
  p.add("steel", tube(V(-0.7, 0.68, 0), V(-0.95, 0.66, 0), 0.04, 8));
  return {
    parts: p.build(),
    rearWheel: lugTyre(rear.r, rear.w, 22, 0.58),
    frontWheel: lugTyre(front.r, front.w, 18, 0.58),
  };
}

/** A single-axle water tank trailer (fire standby): a red-banded white tank, hose reel, pump, its drawbar forward to the hitch. Origin under the axle. */
export function waterTankTrailer(tongue = 3.4) {
  return realize("tankTrailer", waterTankTrailerBuilt(tongue));
}

function waterTankTrailerBuilt(tongue = 3.4) {
  const p = new Parts<Finish>();
  p.add("chassis", box(-2.0, tongue - 0.4, 0.55, 0.75, 0.9));
  p.add("chassis", beam(V(1.4, 0.65, 0), V(tongue, 0.55, 0), 0.14));
  p.add("decal", tube(V(-2.1, 1.65, 0), V(1.7, 1.65, 0), 0.92, 22));
  for (const x of [-2.1, 1.7]) p.add("decal", new THREE.SphereGeometry(0.92, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.28, 1).rotateZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).translate(x, 1.65, 0));
  p.add("tail", tube(V(-2.0, 1.65, 0), V(1.6, 1.65, 0), 0.935, 22).scale(1, 0.12, 1).translate(0, 1.45, 0));
  p.add("chassis", tube(V(0.2, 2.55, 0), V(0.2, 2.72, 0), 0.25, 12)); // filler
  p.add("orange", box(-2.75, -2.35, 0.8, 1.5, 0.9)); // pump unit at the back
  p.add("tail", new THREE.TorusGeometry(0.32, 0.08, 8, 16).rotateY(Math.PI / 2).translate(-2.55, 1.9, 0)); // hose reel
  for (const s of [-1, 1]) {
    p.add("rubber", drum(0, 0.5, s * 0.92, 0.5, 0.3, 18));
    p.add("rim", drum(0, 0.5, s * 1.07, 0.26, 0.02, 12));
    p.add("chassis", box(-0.6, 0.6, 0.95, 1.05, 0.34, s * 0.92)); // mudguard
    p.add("tail", box(-2.05, -2.02, 0.75, 0.9, 0.2, s * 0.85));
  }
  return p.build();
}
