import * as THREE from "three";
import { realize } from "../real/realize";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { beam, box, Parts, plain, prism, tube, V } from "../kit/geo";
import { roadWheel } from "../kit/running";
import type { Finish } from "../kit/livery";

// The grain truck: a cab-over 6×4 tractor unit and a 12.8 m two-hopper bottom-dump grain trailer
// with a roll tarp. Local frames: x forward, y up, z across (left is −z), on the ground. The
// tractor's origin is under its fifth wheel (between the drive axles); the trailer's is its
// kingpin, which sits on that fifth wheel.

export const truck = {
  frontAxle: 3.75,
  driveAxles: [-0.65, 0.65],
  wheelR: 0.52,
  /** trailer: front and rear ends, box sides, the axle group, the two hoppers (centres) */
  trailer: { x0: -11.9, x1: 0.9, half: 1.22, floor: 1.55, top: 3.3, axles: [-9.55, -10.85], hoppers: [-3.4, -7.1] },
};
/** Path distance from the fifth wheel back to the middle of the trailer's axle group. */
export const TRAILER_AXLE = -(truck.trailer.axles[0] + truck.trailer.axles[1]) / 2;
/** The middle of the trailer's box, behind the kingpin. */
export const TRAILER_MID = -(truck.trailer.x0 + truck.trailer.x1) / 2;

type P = Parts<Finish>;

function tractorUnit(p: P) {
  // frame rails, fifth wheel, bumper
  p.add("chassis", box(-1.6, 4.55, 0.7, 1.02, 0.95));
  p.add("steel", box(-0.55, 0.55, 1.08, 1.18, 1.6)); // fifth-wheel plate
  p.add("chassis", box(4.95, 5.45, 0.42, 0.92, 2.42)); // bumper
  // the cab: a tall box, its nose leaning back to the windscreen, a roof deflector
  p.add("paint", prism([[3.05, 1.12], [5.38, 1.12], [5.42, 2.25], [5.28, 3.38], [5.05, 3.72], [3.05, 3.72]], 2.42, 0, 0.04));
  p.add("glass", prism([[5.3, 2.3], [5.39, 2.31], [5.27, 3.32], [5.18, 3.31]], 2.1, 0, 0.0));
  p.add("paint", prism([[3.1, 3.72], [4.95, 3.72], [3.4, 4.25], [3.1, 4.25]], 2.3, 0, 0.03)); // roof deflector
  p.add("accent", box(3.06, 5.4, 1.58, 1.68, 2.46)); // the teal stripe round the cab
  p.add("black", box(5.36, 5.44, 1.2, 2.15, 1.7)); // grille
  for (let y = 1.28; y < 2.1; y += 0.11) p.add("chassis", box(5.4, 5.46, y, y + 0.04, 1.6));
  for (const s of [-1, 1]) {
    p.add("lamp", box(5.38, 5.46, 0.95, 1.12, 0.38, s * 0.86)); // headlights in the bumper corners
    p.add("amber", box(5.3, 5.42, 1.2, 1.32, 0.12, s * 1.18));
    p.add("glass", box(3.95, 5.0, 2.32, 3.28, 0.04, s * 1.215)); // side windows
    p.add("black", box(3.3, 3.32, 1.15, 3.6, 0.02, s * 1.215)); // door seam
    p.add("chassis", box(4.95, 5.02, 2.4, 2.48, 0.06, s * 1.22)); // handle
    // mirrors on their arms
    p.add("chassis", tube(V(5.0, 3.0, s * 1.2), V(5.15, 2.95, s * 1.55), 0.02, 6));
    p.add("chassis", box(5.1, 5.2, 2.5, 3.05, 0.22, s * 1.58));
    // steps under the door, a fuel tank on the left, the battery box on the right
    for (let k = 0; k < 2; k++) p.add("steel", box(3.6, 4.4, 0.55 + k * 0.32, 0.6 + k * 0.32, 0.25, s * 1.12));
    p.add("chassis", prism([[2.0, 0.85], [2.85, 0.85], [2.85, 1.05], [2.0, 1.05]], 0.6, s * 1.25, 0.02));
    // quarter fenders over the drive wheels
    p.add("chassis", box(-1.1, 1.1, 1.18, 1.24, 0.62, s * 0.92));
  }
  p.add("steel", tube(V(2.35, 0.75, -1.05), V(0.95, 0.75, -1.05), 0.32, 18)); // fuel tank
  // exhaust stacks and air intake behind the cab
  for (const s of [-1, 1]) {
    p.add("steel", tube(V(2.85, 1.0, s * 1.02), V(2.85, 4.2, s * 1.02), 0.065, 12));
    p.add("black", tube(V(2.85, 4.2, s * 1.02), V(2.87, 4.28, s * 1.02), 0.075, 12));
  }
  p.add("amber", box(4.6, 4.75, 3.72, 3.82, 1.6)); // roof marker lamps
}

function trailer(p: P) {
  const { x0, x1, half, floor, top, axles, hoppers } = truck.trailer;
  // the box: two sides, the end walls, a top rail along each side, vertical posts outside
  for (const s of [-1, 1]) {
    p.add("paint", box(x0, x1, floor, top, 0.05, s * half));
    p.add("chassis", box(x0 - 0.02, x1 + 0.02, top - 0.04, top + 0.06, 0.1, s * half));
    p.add("chassis", box(x0, x1, floor - 0.1, floor + 0.05, 0.12, s * half)); // bottom rail
    for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.9) p.add("steel", box(x, x + 0.06, floor, top - 0.04, 0.05, s * (half + 0.04)));
    p.add("accent", box(x0 + 0.3, x1 - 0.3, top - 0.45, top - 0.35, 0.02, s * (half + 0.075)));
    p.add("amber", box(x1 - 0.3, x1 - 0.2, floor + 0.15, floor + 0.25, 0.04, s * (half + 0.06)));
    p.add("tail", box(x0 + 0.4, x0 + 0.5, floor + 0.15, floor + 0.25, 0.04, s * (half + 0.06)));
  }
  p.add("paint", box(x1 - 0.05, x1, floor, top, half * 2));
  p.add("paint", box(x0, x0 + 0.05, floor, top, half * 2));
  // two hoppers under the box: square-section frustums down to their gates
  for (const hx of hoppers) {
    const g = new THREE.CylinderGeometry(1.0, 0.24, floor - 0.62, 4, 1, true).rotateY(Math.PI / 4);
    g.scale(1.75 / 1.414, 1, (half * 2 - 0.05) / 1.414).translate(hx, (floor + 0.62) / 2, 0);
    p.add("paint", g);
    p.add("chassis", box(hx - 0.32, hx + 0.32, 0.5, 0.64, 0.42)); // the gate
    p.add("steel", tube(V(hx, 0.57, 0.21), V(hx, 0.57, 0.62), 0.025, 6)); // its crank shaft
  }
  // frame: the kingpin plate in front, the rails over the axles
  p.add("chassis", box(-1.2, x1, 1.15, floor - 0.05, 1.6));
  p.add("chassis", box(x0 + 0.1, -8.6, 1.0, floor - 0.05, 1.1));
  // landing gear (cranked up)
  for (const s of [-1, 1]) {
    p.add("chassis", box(-1.75, -1.55, 0.5, 1.5, 0.12, s * 0.75));
    p.add("chassis", box(-1.8, -1.5, 0.42, 0.5, 0.3, s * 0.75));
  }
  p.add("steel", tube(V(-1.65, 1.2, -0.75), V(-1.65, 1.2, -1.2), 0.02, 6));
  // rear: the under-ride bar, mud flaps, tail lights
  p.add("chassis", box(x0 - 0.1, x0 + 0.05, 0.55, 0.68, 2.2));
  for (const s of [-1, 1]) {
    p.add("chassis", beam(V(x0 + 0.05, 0.62, s * 0.8), V(x0 + 0.05, floor - 0.1, s * 0.8), 0.08));
    p.add("rubber", box(axles[1] - 0.68, axles[1] - 0.62, 0.25, 1.0, 0.55, s * 0.9));
    p.add("tail", box(x0 - 0.03, x0 - 0.01, floor + 0.1, floor + 0.32, 0.3, s * 0.95));
  }
  // a ladder up the front wall
  for (let k = 0; k < 5; k++) p.add("steel", box(x1 + 0.02, x1 + 0.08, 1.75 + k * 0.33, 1.78 + k * 0.33, 0.42, 0.6));
  // the tarp's roll bar runs the length of the right side (the tarp itself moves)
  for (let x = x0 + 0.6; x < x1; x += 1.6) p.add("steel", beam(V(x, top, -half), V(x, top + 0.35, 0), 0.04));
  for (let x = x0 + 0.6; x < x1; x += 1.6) p.add("steel", beam(V(x, top + 0.35, 0), V(x, top, half), 0.04));
}

/** Grain in the trailer at `levels` fill levels: rising inside the box, then a ridge along it. */
export function trailerFillGeometries(levels = 16) {
  const { x0, x1, half, floor, top } = truck.trailer;
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= levels; i++) {
    const f = i / levels;
    const y = floor + 0.04 + Math.min(1, f / 0.82) * (top - 0.08 - floor);
    const parts = [plain(box(x0 + 0.08, x1 - 0.08, floor, y, half * 2 - 0.1))];
    const ridge = Math.max(0, (f - 0.82) / 0.18);
    if (ridge > 0) parts.push(plain(new THREE.CylinderGeometry(1, 1, x1 - x0 - 0.4, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.55 * ridge, half - 0.06).translate((x0 + x1) / 2, y, 0)));
    out.push(mergeGeometries(parts));
  }
  return out;
}

export function buildTruck() {
  return realize("truck", buildTruckBuilt());
}

function buildTruckBuilt() {
  const unit = new Parts<Finish>(), trl = new Parts<Finish>();
  tractorUnit(unit);
  trailer(trl);
  return {
    unit: unit.build(),
    trailer: trl.build(),
    front: roadWheel(truck.wheelR, 0.32),
    dual: roadWheel(truck.wheelR, 0.3, true),
    fill: trailerFillGeometries(),
  };
}

/** The roll tarp: one panel across the top from the left rim (rolled over to the right as it opens), and its roll. */
export function tarpGeometry() {
  return realize("truckTarp", tarpGeometryBuilt());
}

function tarpGeometryBuilt() {
  const { x0, x1, half, top } = truck.trailer;
  const len = x1 - x0 - 0.1;
  return {
    panel: new THREE.PlaneGeometry(len, half * 2 + 0.05).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, top + 0.2, 0),
    roll: new THREE.CylinderGeometry(0.09, 0.09, len, 10).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, top + 0.2, 0),
  };
}
