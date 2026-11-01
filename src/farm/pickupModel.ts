import * as THREE from "three";
import { realize } from "../real/realize";
import { box, drum, Parts, prism, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";

// The farm's double-cab pickups, in the fleet livery: the manager's, with a roll bar over the
// bed, and the field service truck, whose bed carries a diesel transfer tank with its pump and
// hose reel, a drum of oil and the fire extinguisher. Local frame: origin on the ground midway
// between the axles, x forward, y up, z across. The body is one side profile with the wheel
// arches cut into it.

export const pickup = { rearX: -1.55, frontX: 1.6, r: 0.39, w: 0.27, z: 0.8, half: 0.93, length: 5.5 };

/** The body's side profile: bumper to tailgate, the arches cut round both wheels, the bed dropped to its floor. */
function sideProfile() {
  const { rearX, frontX, r } = pickup, R = r + 0.08, base = 0.55;
  const a0 = Math.asin((base - r) / R);
  const arch = (cx: number) => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 12; k++) {
      const a = Math.PI - a0 - (k / 12) * (Math.PI - 2 * a0);
      out.push([cx + Math.cos(a) * R, r + Math.sin(a) * R]);
    }
    return out;
  };
  return [
    [-2.62, base], ...arch(rearX), ...arch(frontX), [2.62, base], [2.7, 0.74], [2.68, 0.98], [2.55, 1.14], [1.3, 1.21], [-0.98, 1.23], [-0.98, 0.8], [-2.62, 0.8],
  ] as [number, number][];
}

export function buildPickup(kind: "crew" | "service") {
  return realize(kind === "crew" ? "pickupCrew" : "pickupService", buildPickupBuilt(kind));
}

function buildPickupBuilt(kind: "crew" | "service") {
  const p = new Parts<Finish>();
  const { rearX, frontX, half } = pickup;
  p.add("paint", prism(sideProfile(), half * 2 - 0.07, 0, 0.035));
  // the cab: glass, roof, pillars, door shut lines and handles, mirrors, the side steps
  p.add("glass", prism([[1.28, 1.2], [0.62, 1.83], [-0.9, 1.85], [-0.96, 1.2]], 1.7, 0, 0.02));
  p.add("paint", box(-0.93, 0.66, 1.83, 1.92, 1.72));
  for (const s of [-1, 1]) {
    const z = s * 0.86;
    p.add("paint", tube(V(1.28, 1.22, z), V(0.62, 1.86, z), 0.045, 6));
    p.add("paint", box(-0.02, 0.1, 1.2, 1.86, 0.06, z));
    p.add("paint", box(-0.97, -0.84, 1.2, 1.88, 0.06, z));
    for (const x of [1.24, 0.04, -0.94]) p.add("black", box(x - 0.008, x + 0.008, 0.6, 1.2, 0.02, s * half));
    for (const x of [0.88, -0.32]) p.add("chassis", box(x - 0.1, x + 0.1, 1.08, 1.12, 0.03, s * (half + 0.005)));
    p.add("black", box(1.08, 1.2, 1.3, 1.52, 0.05, s * (half + 0.13)));
    p.add("black", tube(V(1.14, 1.32, s * half), V(1.14, 1.4, s * (half + 0.11)), 0.015, 5));
    p.add("chassis", box(-0.9, 1.2, 0.42, 0.47, 0.18, s * (half + 0.06)));
    p.add("accent", box(-2.55, 2.45, 0.93, 0.99, 0.01, s * (half + 0.003)));
    // the black arch flares and the mud flaps
    for (const cx of [rearX, frontX]) {
      const f: [number, number][] = [];
      for (let k = 0; k <= 10; k++) {
        const a = Math.PI - 0.32 - (k / 10) * (Math.PI - 0.64);
        f.push([cx + Math.cos(a) * 0.5, pickup.r + Math.sin(a) * 0.5]);
      }
      for (let k = 10; k >= 0; k--) {
        const a = Math.PI - 0.32 - (k / 10) * (Math.PI - 0.64);
        f.push([cx + Math.cos(a) * 0.56, pickup.r + Math.sin(a) * 0.56]);
      }
      p.add("black", prism(f, 0.06, s * (half + 0.01), 0));
      p.add("black", box(cx - 0.55, cx - 0.53, 0.18, 0.5, 0.26, s * 0.8));
    }
  }
  // the front: grille, lamps, bumper with its skid plate; the back: tail lamps, tailgate, step bumper
  p.add("black", box(2.64, 2.72, 0.72, 0.98, 1.1));
  for (let y = 0.76; y < 0.96; y += 0.06) p.add("chassis", box(2.71, 2.73, y, y + 0.02, 1.06));
  for (const s of [-1, 1]) {
    p.add("lamp", box(2.6, 2.69, 0.9, 1.02, 0.32, s * 0.7));
    p.add("amber", box(2.62, 2.7, 0.8, 0.86, 0.18, s * 0.78));
    p.add("tail", box(-2.66, -2.6, 0.88, 1.16, 0.1, s * 0.87));
  }
  p.add("chassis", box(2.66, 2.84, 0.42, 0.68, 1.9));
  p.add("steel", box(2.5, 2.78, 0.3, 0.36, 1.0));
  p.add("chassis", box(-2.78, -2.6, 0.42, 0.6, 1.86));
  // the bed: walls, floor, tailgate
  for (const s of [-1, 1]) p.add("paint", box(-2.6, -0.98, 0.8, 1.23, 0.07, s * (half - 0.035)));
  p.add("paint", box(-2.62, -2.55, 0.6, 1.2, half * 2 - 0.06));
  p.add("black", box(-2.55, -0.98, 0.8, 0.83, half * 2 - 0.14));
  p.add("paint", box(-1.06, -0.98, 0.8, 1.3, half * 2 - 0.1));
  // a beacon on the cab roof, as every vehicle working the fields carries
  p.add("chassis", box(-0.2, 0.2, 1.92, 1.95, 0.25));
  if (kind === "crew") {
    // the roll bar behind the cab, its work lamps
    for (const s of [-1, 1]) p.add("steel", tube(V(-1.15, 1.23, s * 0.82), V(-1.15, 1.98, s * 0.72), 0.04, 8));
    p.add("steel", tube(V(-1.15, 1.98, -0.72), V(-1.15, 1.98, 0.72), 0.04, 8));
    for (const s of [-1, 1]) p.add("lamp", box(-1.12, -1.05, 2.0, 2.1, 0.16, s * 0.4));
  } else {
    // the transfer tank, its pump and the hose on its reel, the oil drum, the extinguisher
    const fl = 0.83;
    p.add("decal", box(-1.85, -1.1, fl, fl + 0.78, 1.12, -0.06));
    p.add("accent", box(-1.852, -1.098, fl + 0.5, fl + 0.6, 1.122, -0.06));
    p.add("chassis", tube(V(-1.45, fl + 0.78, 0.3), V(-1.45, fl + 0.86, 0.3), 0.07, 10));
    p.add("orange", box(-2.4, -2.1, fl, fl + 0.3, 0.2, 0.1));
    for (const dz of [-0.18, 0.18]) p.add("chassis", drum(-2.25, fl + 0.32, -0.35 + dz, 0.28, 0.04, 16));
    p.add("black", drum(-2.25, fl + 0.32, -0.35, 0.22, 0.34, 16));
    p.add("black", tube(V(-2.25, fl + 0.32, -0.12), V(-2.2, fl + 0.15, 0.05), 0.025, 6));
    p.add("black", tube(V(-2.1, fl + 0.2, 0.1), V(-1.85, fl + 0.5, 0.1), 0.025, 6));
    p.add("accent", new THREE.CylinderGeometry(0.27, 0.27, 0.86, 16).translate(-2.25, fl + 0.43, 0.55));
    for (const y of [0.25, 0.6]) p.add("chassis", new THREE.CylinderGeometry(0.285, 0.285, 0.03, 16).translate(-2.25, fl + y, 0.55));
    p.add("tail", new THREE.CylinderGeometry(0.08, 0.08, 0.5, 10).translate(-2.0, fl + 0.25, -0.75));
  }
  return { parts: p.build(), wheel: lugTyre(pickup.r, pickup.w, 20, 0.62) };
}

/** A staff car: a plain four-door saloon. Its body is the "decal" finish, swapped for the car's own paint when drawn. */
export const sedan = { rearX: -1.32, frontX: 1.36, r: 0.31, z: 0.76, half: 0.89 };

export function buildSedan() {
  return realize("sedan", buildSedanBuilt());
}

function buildSedanBuilt() {
  const p = new Parts<Finish>();
  const { rearX, frontX, r, half } = sedan, R = r + 0.06, base = 0.36;
  const a0 = Math.asin(Math.min(1, (base - r) / R));
  const arch = (cx: number) => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 12; k++) {
      const a = Math.PI - a0 - (k / 12) * (Math.PI - 2 * a0);
      out.push([cx + Math.cos(a) * R, r + Math.sin(a) * R]);
    }
    return out;
  };
  p.add("decal", prism([[-2.28, base], ...arch(rearX), ...arch(frontX), [2.26, base], [2.32, 0.58], [2.24, 0.78], [1.2, 0.9], [-1.7, 0.95], [-2.3, 0.86], [-2.34, 0.6]], half * 2 - 0.06, 0, 0.04));
  p.add("glass", prism([[1.2, 0.89], [0.45, 1.36], [-1.05, 1.38], [-1.72, 0.94]], half * 2 - 0.2, 0, 0.02));
  p.add("decal", box(-1.02, 0.42, 1.36, 1.42, half * 2 - 0.22));
  for (const s of [-1, 1]) {
    p.add("decal", box(-0.12, 0.0, 0.92, 1.37, 0.05, s * (half - 0.11)));
    for (const x of [1.15, -0.06, -1.25]) p.add("black", box(x - 0.008, x + 0.008, 0.42, 0.9, 0.02, s * half));
    p.add("black", box(0.95, 1.06, 0.98, 1.12, 0.05, s * (half + 0.08)));
    p.add("lamp", box(2.2, 2.29, 0.66, 0.76, 0.34, s * 0.62));
    p.add("tail", box(-2.33, -2.28, 0.66, 0.8, 0.3, s * 0.64));
    p.add("chassis", box(0.6, 0.78, 0.74, 0.77, 0.02, s * (half + 0.005)));
    p.add("chassis", box(-0.62, -0.44, 0.74, 0.77, 0.02, s * (half + 0.005)));
  }
  p.add("black", box(2.22, 2.31, 0.42, 0.62, 1.2));
  p.add("chassis", box(2.24, 2.4, 0.26, 0.44, 1.74));
  p.add("chassis", box(-2.42, -2.28, 0.26, 0.44, 1.74));
  const tyre = new THREE.CylinderGeometry(r, r, 0.2, 18).rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.21, 12).rotateX(Math.PI / 2);
  return { parts: p.build(), wheel: { tyre, rim } };
}
