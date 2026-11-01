import * as THREE from "three";
import { realize } from "../real/realize";
import { beam, box, drum, Parts, prism, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";
import { baler } from "./baler";

// A variable-chamber round baler (1.5 m bales) in the fleet's livery: the pickup reel under the
// drawbar lifting the windrow in, the fixed front of the chamber with the net-wrap unit on top,
// and the tailgate (the rear half of the chamber), hinged at the top, that swings up to let the
// bale roll out over the kicker. Local frame: origin on the ground under the axle, x forward
// (toward the tractor), y up, z across. The tailgate and the pickup reel are separate parts.

export const balerParts = {
  wheel: { r: 0.48, w: 0.42, z: 1.18 },
  hinge: [-0.32, 2.5] as [number, number],
  chamber: { x: -0.32, y: 1.38, r: 0.86 },
  reel: { x: baler.pickupX, y: 0.34, r: 0.2, w: 2.1 },
};

/** A round-cornered side profile (x, y) for the chamber's fixed front. */
function frontProfile(): [number, number][] {
  return [[-0.32, 0.45], [1.05, 0.45], [1.2, 0.9], [1.2, 2.25], [0.95, 2.62], [0.4, 2.78], [-0.32, 2.62]];
}

export function buildBaler() {
  return realize("baler", buildBalerBuilt());
}

function buildBalerBuilt() {
  const p = new Parts<Finish>();
  const { wheel, reel } = balerParts;
  // the main frame and axle, the fixed front of the chamber with its side shields
  p.add("chassis", box(-0.6, 1.0, 0.42, 0.62, 2.0));
  p.add("chassis", drum(0, wheel.r, 0, 0.07, wheel.z * 2 - 0.2, 10));
  p.add("paint", prism(frontProfile(), 2.24, 0, 0.03));
  for (const s of [-1, 1]) {
    p.add("accent", box(-0.3, 1.18, 1.2, 1.32, 0.02, s * 1.13));
    p.add("black", box(0.2, 0.9, 0.55, 0.6, 0.03, s * 1.13)); // the shield's lower seam
    p.add("chassis", box(-0.25, 0.25, 0.42, 0.95, 0.12, s * (wheel.z - 0.32))); // axle stub housing
    p.add("amber", box(1.1, 1.18, 1.9, 2.02, 0.08, s * 1.1));
  }
  // the net-wrap unit on top at the front, its hinged cover
  p.add("paint", box(0.5, 1.15, 2.55, 2.95, 1.9));
  p.add("accent", box(0.48, 1.17, 2.94, 2.98, 1.92));
  p.add("black", box(1.12, 1.17, 2.6, 2.9, 1.6));
  // the pickup's housing and wind guard, the gauge wheels; the feed rotor's cover behind the reel
  p.add("chassis", box(reel.x - 0.35, reel.x + 0.15, 0.25, 0.62, reel.w + 0.2));
  for (let k = -4; k <= 4; k++) p.add("steel", tube(V(reel.x + 0.42, 0.42, k * 0.24), V(reel.x - 0.05, 0.75, k * 0.24), 0.012, 4));
  p.add("steel", tube(V(reel.x + 0.45, 0.42, -1.05), V(reel.x + 0.45, 0.42, 1.05), 0.03, 6));
  for (const s of [-1, 1]) {
    p.add("rubber", drum(reel.x + 0.25, 0.18, s * 1.2, 0.18, 0.12, 14));
    p.add("chassis", beam(V(reel.x + 0.25, 0.18, s * 1.13), V(reel.x - 0.25, 0.5, s * 1.08), 0.06));
  }
  p.add("black", box(reel.x - 0.6, reel.x - 0.25, 0.4, 0.75, reel.w));
  // the drawbar: an A-frame to the hitch eye, its jack; the PTO shaft in its orange guard
  const T = baler.tongue;
  for (const s of [-1, 1]) p.add("chassis", beam(V(1.15, 0.95, s * 0.8), V(T - 1.2, 0.72, 0), 0.13));
  p.add("chassis", beam(V(T - 1.3, 0.72, 0), V(T - 0.1, 0.58, 0), 0.14));
  p.add("steel", tube(V(T, 0.52, 0), V(T, 0.64, 0), 0.08, 10).rotateX(0));
  p.add("chassis", tube(V(T - 1.6, 0.72, 0.18), V(T - 1.4, 0.98, 0.42), 0.04, 6)); // the jack, folded
  p.add("orange", tube(V(T - 0.25, 0.62, 0), V(1.35, 0.98, 0), 0.075, 10));
  p.add("chassis", box(1.15, 1.35, 0.85, 1.15, 0.35)); // the gearbox
  // the bale kicker behind, at the ground
  for (const s of [-1, 1]) p.add("steel", tube(V(-0.6, 0.42, s * 0.75), V(-1.55, 0.3, s * 0.75), 0.04, 6));
  p.add("steel", tube(V(-1.55, 0.3, -0.75), V(-1.55, 0.3, 0.75), 0.05, 8));
  return { parts: p.build(), wheel: lugTyre(wheel.r, wheel.w, 16, 0.6) };
}

/** The tailgate, in a frame whose origin is its hinge: the rear half of the chamber, its belts' rollers showing at the sides, lamps and the slow-vehicle triangle. */
export function buildTailgate() {
  return realize("balerTailgate", buildTailgateBuilt());
}

function buildTailgateBuilt() {
  const p = new Parts<Finish>();
  const [hx, hy] = balerParts.hinge;
  const { x: cx, y: cy, r } = balerParts.chamber;
  const R = r + 0.14;
  // the shell's side profile: the half circle round the back, closed along the front edge
  const prof: [number, number][] = [];
  for (let k = 0; k <= 18; k++) {
    const a = Math.PI / 2 + (k / 18) * Math.PI;
    prof.push([cx + Math.cos(a) * R - hx, cy + Math.sin(a) * R - hy]);
  }
  prof.push([cx - hx + 0.05, cy - R - hy], [cx - hx + 0.05, cy + R - hy]);
  p.add("paint", prism(prof, 2.24, 0, 0)); // (no bevel: on the curve it would show as a row of facets)
  for (const s of [-1, 1]) {
    p.add("accent", new THREE.TorusGeometry(R - 0.12, 0.03, 4, 24, Math.PI).rotateZ(Math.PI / 2).translate(cx - hx, cy - hy, s * 1.13));
    for (const a of [2.0, 2.6, 3.2, 3.8, 4.4]) p.add("chassis", drum(cx - hx + Math.cos(a) * (R - 0.25), cy - hy + Math.sin(a) * (R - 0.25), s * 1.14, 0.09, 0.04, 10));
    p.add("tail", box(cx - hx - R - 0.02, cx - hx - R + 0.03, cy - hy - 0.55, cy - hy - 0.35, 0.18, s * 0.85));
    p.add("amber", box(cx - hx - R - 0.02, cx - hx - R + 0.03, cy - hy - 0.3, cy - hy - 0.2, 0.12, s * 0.85));
  }
  // the slow-moving-vehicle triangle on the back
  const tri = new THREE.Shape([new THREE.Vector2(-0.22, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(0, 0.38)]);
  p.add("orange", new THREE.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(cx - hx - R - 0.03, cy - hy + 0.05, 0));
  return p.build();
}

/** The pickup reel, in a frame centred on its axle: the drum and its rows of spring tines. */
export function buildReel() {
  return realize("balerReel", buildReelBuilt());
}

function buildReelBuilt() {
  const p = new Parts<Finish>();
  const { r, w } = balerParts.reel;
  p.add("chassis", drum(0, 0, 0, r * 0.7, w, 12));
  for (let row = 0; row < 5; row++) {
    const a = (row / 5) * Math.PI * 2, d = V(Math.cos(a), Math.sin(a), 0);
    for (let z = -w / 2 + 0.08; z <= w / 2 - 0.08; z += 0.12) p.add("steel", tube(d.clone().multiplyScalar(r * 0.6).setZ(z), d.clone().multiplyScalar(r * 1.55).setZ(z), 0.008, 3));
  }
  return p.build();
}
