import * as THREE from "three";
import { fieldA, passWidth, passX0, passZ0, passZ1 } from "./layout";
import type { HarvestState } from "./harvest";

// The combine's day, planned once as a path with a speed along every metre of it, so where it
// is at any time is a lookup (no frame-by-frame integration: the farm clock can be scrubbed).
// One cycle: pass 0 north from the front of the live block, a loop turn in the back headland,
// pass 1 south, a loop turn on last week's stubble, and so on east across the block; after the
// last pass it drives back across the stubble to pass 0 while the block grows back.

/** Header reach ahead of the drive axle (the cutterbar). */
export const CUT_X = 4.95;
const TURN_R = passWidth / 2;
/** Cutting, turning and running-empty speeds, m/s (about 6.5, 4.3 and 9 km/h). */
export const V_CUT = 1.8;
export const V_TURN = 1.2, V_RUN = 2.5;
const STEP = 0.5;

type Sample = { x: number; z: number; t: number; s: number; pass: number; kind: "pass" | "turn" | "return" };

/** Arc-length samples of the whole cycle, each with its arrival time. */
function plan() {
  const out: Sample[] = [];
  let t = 0, s = 0;
  const push = (x: number, z: number, v: number, pass: number, kind: Sample["kind"]) => {
    const last = out[out.length - 1];
    if (last) {
      const d = Math.hypot(x - last.x, z - last.z);
      s += d;
      t += d / v;
    }
    out.push({ x, z, t, s, pass, kind });
  };
  const line = (x0: number, z0: number, x1: number, z1: number, v: number, pass: number, kind: Sample["kind"]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STEP));
    for (let i = out.length ? 1 : 0; i <= n; i++) push(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, v, pass, kind);
  };
  const arc = (cx: number, cz: number, r: number, a0: number, a1: number, v: number, pass: number, kind: Sample["kind"]) => {
    const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / STEP));
    for (let i = 1; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      push(cx + Math.cos(a) * r, cz + Math.sin(a) * r, v, pass, kind);
    }
  };
  const north = passZ0 - 2, south = passZ1 + 2;
  for (let k = 0; k < fieldA.passes; k++) {
    const x = passX0 + (k + 0.5) * passWidth;
    const last = k === fieldA.passes - 1;
    if (k % 2 === 0) {
      line(x, k === 0 ? south + 14 : south, x, north, V_CUT, k, "pass");
      if (!last) arc(x + TURN_R, north, TURN_R, Math.PI, Math.PI * 2, V_TURN, k, "turn");
    } else {
      line(x, north, x, south, V_CUT, k, "pass");
      if (!last) arc(x + TURN_R, south, TURN_R, Math.PI, 0, V_TURN, k, "turn");
    }
  }
  // home across the stubble to the start of pass 0: south, west, then north into the block
  const xe = passX0 + (fieldA.passes - 0.5) * passWidth, x0 = passX0 + 0.5 * passWidth, R = 7, zr = south + 14 + R + 3;
  line(xe, south, xe, zr - R, V_RUN, fieldA.passes, "return");
  arc(xe - R, zr - R, R, 0, Math.PI / 2, V_TURN, fieldA.passes, "return");
  line(xe - R, zr, x0 + R, zr, V_RUN, fieldA.passes, "return");
  arc(x0 + R, zr - R, R, Math.PI / 2, Math.PI, V_TURN, fieldA.passes, "return");
  line(x0, zr - R, x0, south + 14, V_RUN, fieldA.passes, "return");
  return out;
}

const samples = plan();
/** Length of one cycle in seconds (about half an hour). */
export const CYCLE = samples[samples.length - 1].t;
/** How long the block takes to grow back during the drive home, and how long after the last pass it starts (the cart's last trip home crosses it). */
const REGROW = 40, REGROW_DELAY = 25;
const returnStart = samples.find((p) => p.kind === "return")!.t + REGROW_DELAY;
/** When the finished block starts growing back (everything on it must be off by then). */
export const REGROW_START = returnStart;

export type CombineState = {
  x: number;
  z: number;
  /** unit heading in xz */
  fx: number;
  fz: number;
  /** ground speed m/s, and metres driven since the cycle began (for wheels and tracks) */
  v: number;
  s: number;
  /** path curvature, 1/m (positive turning left) */
  curve: number;
  cutting: boolean;
  harvest: HarvestState;
};

/** Where the combine is, and how far the harvest has got, at farm time t. */
export function combineAt(time: number): CombineState {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (samples[m].t <= t) lo = m;
    else hi = m;
  }
  const a = samples[lo], b = samples[hi];
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
  // heading and curvature from a little way either side, so they turn smoothly
  const back = samples[Math.max(0, lo - 2)], ahead = samples[Math.min(samples.length - 1, hi + 2)];
  let fx = ahead.x - back.x, fz = ahead.z - back.z;
  const len = Math.hypot(fx, fz) || 1;
  fx /= len;
  fz /= len;
  const h0 = Math.atan2(b.z - back.z, b.x - back.x), h1 = Math.atan2(ahead.z - a.z, ahead.x - a.x);
  let dh = h1 - h0;
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  const curve = -dh / Math.max(0.5, ahead.s - back.s); // world z is down-screen: a left turn lowers the atan2 angle
  const v = (b.s - a.s) / Math.max(1e-6, b.t - a.t);
  const s = a.s + (b.s - a.s) * f;

  // the harvest, from where the header is
  let harvest: HarvestState;
  if (a.kind === "return") harvest = { passes: fieldA.passes, progress: 0, regrow: THREE.MathUtils.clamp((t - returnStart) / REGROW, 0, 1) };
  else if (a.kind === "turn") harvest = { passes: a.pass + 1, progress: 0, regrow: 0 };
  else {
    const front = z + fz * CUT_X;
    const span = passZ1 - passZ0;
    const progress = a.pass % 2 === 0 ? (passZ1 - front) / span : (front - passZ0) / span;
    harvest = { passes: a.pass, progress: Math.min(1, Math.max(0, progress)), regrow: 0 };
  }
  const cutting = a.kind === "pass" && harvest.progress > 0 && harvest.progress < 1;
  return { x, z, fx, fz, v, s, curve, cutting, harvest };
}

/** The farm time the page opens at: pass 0 a third of the way up the field, in the hero shot. */
export const OPENING = (() => {
  const start = samples.find((p) => p.kind === "pass")!;
  const target = passZ1 - (passZ1 - passZ0) * 0.32 + CUT_X;
  const at = samples.find((p) => p.kind === "pass" && p.pass === 0 && p.z <= target) ?? start;
  return at.t;
})();

/** Pass k's centre line, and the farm time its header enters the crop (progress 0); it then cuts at V_CUT. */
export const passes = Array.from({ length: fieldA.passes }, (_, k) => {
  const x = passX0 + (k + 0.5) * passWidth;
  const north = k % 2 === 0;
  // the header enters the block when the machine's centre is CUT_X short of its edge (on the
  // later passes that happens just before the straight begins, at the end of the turn)
  const entry = north ? passZ1 + CUT_X : passZ0 - CUT_X;
  const start = samples.find((p) => p.kind === "pass" && p.pass === k)!;
  const t0 = start.t + (north ? start.z - entry : entry - start.z) / V_CUT;
  return { x, north, t0, dur: (passZ1 - passZ0) / V_CUT };
});
/** Farm time when pass k's header is at `progress` (0–1) of the block. */
export const passTime = (k: number, progress: number) => passes[k].t0 + progress * passes[k].dur;
