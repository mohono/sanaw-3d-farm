import * as THREE from "three";
import { beam, box3, Parts, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { SiteFinish } from "../kit/site";
import { pivot } from "./layout";

// The center pivot, galvanised like the real ones: a pyramid pivot point with its riser,
// collector ring and control panel; three 49 m spans, each a slightly arched 168 mm pipe
// carried by a bowstring truss of rods and V-jacks, with drops every ~2.5 m (gooseneck,
// hose, pressure regulator, spray plate just above the maize); each span ending on a drive
// tower: A-frame legs, base beam, gearmotor, wheel gearboxes and two lugged wheels; then the
// 9 m overhang on its cables, the end gun with its booster pump, and the end light.
// A span is built along +x from its inner joint (origin, at pipe height) to its outer tower.

/** Pipe height above the ground at the towers (high profile, for maize). */
export const PIPE_Y = 4.4;
/** Height of the spray plates above the ground: just over the tassels. */
export const PLATE_Y = 2.75;
export const DROP_EVERY = 2.45;
export const WHEEL_R = 0.62;

type SP = Parts<SiteFinish>;

/** The pipe's bow: how far it arches up at fraction t of the span. */
export const bow = (t: number) => 0.45 * Math.sin(Math.PI * t);

/** Drop positions along a span (distance from the inner joint). */
export const dropsAlong = (L: number) => {
  const out: number[] = [];
  for (let d = DROP_EVERY; d < L - 1; d += DROP_EVERY) out.push(d);
  return out;
};

function pipe(p: SP, L: number) {
  const pts = Array.from({ length: 13 }, (_, i) => V((i / 12) * L, bow(i / 12), 0));
  p.add("galv", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.084, 10, false));
  // flanges where the pipe sections bolt together
  for (let k = 1; k < 6; k++) {
    const t = k / 6;
    p.add("galvDark", new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12).rotateZ(Math.PI / 2).translate(t * L, bow(t), 0));
  }
}

/** The truss under a span: two rod chords sagging below the pipe, V-jacks up to it. */
function truss(p: SP, L: number) {
  const chord = (t: number, s: number) => V(t * L, bow(t) - 0.15 - 1.75 * Math.sin(Math.PI * t), s * (0.18 + 0.42 * Math.sin(Math.PI * t)));
  const n = 8;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) p.add("galvDark", tube(chord(i / n, s), chord((i + 1) / n, s), 0.018, 4));
  for (let i = 1; i < n; i++) {
    const t = i / n, top = V(t * L, bow(t) - 0.08, 0);
    for (const s of [-1, 1]) p.add("galvDark", beam(top, chord(t, s), 0.04, 0.04));
    p.add("galvDark", tube(chord(t, -1), chord(t, 1), 0.015, 4));
    // diagonal angle braces from each V-jack to the next one's foot
    if (i < n - 1) p.add("galvDark", tube(top, chord((i + 1) / n, i % 2 ? 1 : -1), 0.012, 4));
  }
}

/** The drops along a span: gooseneck over the pipe, hose down, regulator, spray plate (at PLATE_Y above the pipe's ground). */
function drops(p: SP, L: number) {
  for (const d of dropsAlong(L)) {
    const t = d / L, y = bow(t);
    p.add("galv", new THREE.TorusGeometry(0.08, 0.016, 4, 8, Math.PI).translate(d + 0.08, y + 0.08, 0));
    const bottom = PLATE_Y - PIPE_Y;
    p.add("dark", tube(V(d + 0.16, y + 0.06, 0), V(d + 0.16, bottom + 0.35, 0), 0.016, 4));
    p.add("dark", new THREE.CylinderGeometry(0.035, 0.035, 0.18, 8).translate(d + 0.16, bottom + 0.25, 0));
    p.add("blue", new THREE.CylinderGeometry(0.09, 0.05, 0.05, 10).translate(d + 0.16, bottom + 0.1, 0));
  }
}

/** A drive tower at x = L (the end of the span), its base beam across the span (along z), on the ground at PIPE_Y below. */
function tower(p: SP, L: number) {
  const g = -PIPE_Y, beamY = g + WHEEL_R + 0.12;
  p.add("galv", new THREE.SphereGeometry(0.16, 10, 8).translate(L, 0, 0)); // the flex joint
  for (const s of [-1, 1]) {
    p.add("galvDark", beam(V(L, -0.1, 0), V(L, beamY + 0.1, s * 1.35), 0.09, 0.09));
    p.add("galvDark", beam(V(L, beamY + 1.4, s * 0.85), V(L, beamY + 0.1, 0), 0.05, 0.05)); // cross brace
  }
  p.add("galvDark", box3(L - 0.1, L + 0.1, beamY - 0.1, beamY + 0.1, -1.55, 1.55));
  // gearmotor in the middle, drive shafts out to the wheel gearboxes
  p.add("dark", box3(L - 0.2, L + 0.2, beamY + 0.1, beamY + 0.45, -0.25, 0.25));
  p.add("blue", new THREE.CylinderGeometry(0.13, 0.13, 0.42, 12).rotateZ(Math.PI / 2).translate(L + 0.3, beamY + 0.27, 0));
  for (const s of [-1, 1]) {
    p.add("galv", tube(V(L, beamY, s * 0.25), V(L, beamY - 0.05, s * 1.35), 0.025, 6));
    p.add("dark", box3(L + 0.08, L + 0.35, beamY - 0.35, beamY + 0.05, s * 1.55 - 0.18, s * 1.55 + 0.18));
  }
  // the tower box with its alignment linkage
  p.add("white", box3(L - 0.15, L + 0.15, -1.6, -0.9, 0.12, 0.42));
  p.add("galvDark", tube(V(L, -0.9, 0.27), V(L - 1.2, -0.15, 0), 0.012, 4));
}

/** One span with the drive tower at its outer end. */
export function spanGeometry(L: number) {
  const p: SP = new Parts<SiteFinish>();
  pipe(p, L);
  truss(p, L);
  drops(p, L);
  tower(p, L);
  return p.build();
}

/** A tower's two wheels (tyre and rim), on an axle along x, about the wheel centre. */
export function towerWheel() {
  return lugTyre(WHEEL_R, 0.3, 18, 0.55);
}

/** The overhang beyond the last tower: a lighter pipe on cables from a short mast, its drops, the end gun's riser and the end light. */
export function overhangGeometry(L: number) {
  const p: SP = new Parts<SiteFinish>();
  p.add("galv", tube(V(0, 0, 0), V(L, -0.35, 0), 0.06, 10));
  p.add("galvDark", tube(V(0.3, 0, 0), V(0.3, 1.6, 0), 0.04, 6));
  for (const t of [0.5, 1]) p.add("dark", tube(V(0.3, 1.6, 0), V(L * t, -0.35 * t + 0.05, 0), 0.008, 3));
  for (let d = DROP_EVERY; d < L - 0.6; d += DROP_EVERY) {
    const y = -0.35 * (d / L);
    p.add("dark", tube(V(d, y, 0), V(d, PLATE_Y - PIPE_Y + 0.3, 0), 0.016, 4));
    p.add("blue", new THREE.CylinderGeometry(0.09, 0.05, 0.05, 10).translate(d, PLATE_Y - PIPE_Y + 0.1, 0));
  }
  p.add("galv", tube(V(L, -0.35, 0), V(L, 0.1, 0), 0.07, 10)); // end gun riser
  p.add("galvDark", new THREE.CylinderGeometry(0.11, 0.11, 0.18, 12).translate(L, 0.15, 0));
  // the booster pump on the last tower's beam
  p.add("blue", box3(-0.4, 0.4, -PIPE_Y + 0.85, -PIPE_Y + 1.25, 0.6, 1.0));
  p.add("galv", tube(V(0, -PIPE_Y + 1.25, 0.8), V(0, -0.05, 0.05), 0.04, 6));
  return p.build();
}

/** The end gun's barrel on its swivel (about the riser top): angled up 24°, pointing along +x. */
export function gunGeometry() {
  const p: SP = new Parts<SiteFinish>();
  p.add("galvDark", box3(-0.12, 0.12, 0, 0.22, -0.1, 0.1));
  const dir = V(Math.cos(0.42), Math.sin(0.42), 0);
  p.add("copper", tube(V(0, 0.15, 0), V(0, 0.15, 0).addScaledVector(dir, 0.95), 0.06, 10, 0.035));
  p.add("dark", tube(V(-0.1, 0.25, 0), V(-0.35, 0.45, 0), 0.02, 4)); // the reversing arm
  return p.build();
}

/** The pivot point: concrete pad, four-legged pyramid, riser, the panel on its post. Static (world: centred on the pivot). */
export function pivotPointGeometry(g: number) {
  const p: SP = new Parts<SiteFinish>();
  const { x, z } = pivot;
  p.add("concrete", box3(x - 2.6, x + 2.6, g - 0.3, g + 0.2, z - 2.6, z + 2.6));
  const top = V(x, g + PIPE_Y + 0.5, z);
  for (const [dx, dz] of [[-1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]]) {
    p.add("galvDark", beam(V(x + dx, g + 0.2, z + dz), top, 0.12, 0.12));
    p.add("galvDark", box3(x + dx - 0.25, x + dx + 0.25, g + 0.2, g + 0.3, z + dz - 0.25, z + dz + 0.25));
  }
  for (const h of [1.2, 2.6]) {
    const k = 1 - (h - 0.2) / (PIPE_Y + 0.3), r = 1.9 * k;
    const c = [V(-r, 0, -r), V(r, 0, -r), V(r, 0, r), V(-r, 0, r)].map((v) => v.add(V(x, g + h, z)));
    for (let i = 0; i < 4; i++) p.add("galvDark", tube(c[i], c[(i + 1) % 4], 0.03, 4));
  }
  p.add("galv", tube(V(x, g - 0.2, z), V(x, g + PIPE_Y - 0.1, z), 0.11, 14)); // riser
  p.add("galvDark", new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14).translate(x, g + 0.35, z));
  // the main control panel on its post, with status lamps and a disconnect
  p.add("galvDark", tube(V(x + 2.2, g, z + 1.0), V(x + 2.2, g + 2.0, z + 1.0), 0.05, 8));
  p.add("white", box3(x + 2.27, x + 2.6, g + 1.1, g + 2.0, z + 0.55, z + 1.45));
  p.add("dark", box3(x + 2.6, x + 2.62, g + 1.75, g + 1.95, z + 0.7, z + 1.3)); // the display
  p.add("galvDark", box3(x + 2.27, x + 2.5, g + 0.55, g + 0.95, z + 0.75, z + 1.25)); // disconnect
  return p.build();
}

/** The pivot top: swivel elbow and the collector ring (turns with the first span). */
export function pivotTopGeometry() {
  const p: SP = new Parts<SiteFinish>();
  p.add("galv", new THREE.TorusGeometry(0.4, 0.11, 8, 12, Math.PI / 2).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(0.4, -0.4, 0));
  p.add("galvDark", new THREE.CylinderGeometry(0.2, 0.2, 0.25, 14).translate(0, -0.55, 0));
  p.add("white", new THREE.CylinderGeometry(0.22, 0.22, 0.45, 14).translate(0, 0.65, 0)); // collector ring
  p.add("galvDark", new THREE.ConeGeometry(0.3, 0.2, 14).translate(0, 0.98, 0));
  return p.build();
}
