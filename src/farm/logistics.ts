import * as THREE from "three";
import { combine } from "./combineModel";
import { cart, CART_TONGUE, cartSpout, tractor } from "./cartModel";
import { fieldA, passZ0, passZ1, truckSpots, yardLane } from "./layout";
import { Path, Schedule } from "../kit/path";
import { combineAt, CUT_X, CYCLE, passes, passTime } from "./route";
import { TRAILER_AXLE, TRAILER_MID, truck } from "./truckModel";

// How the grain leaves the field. The combine unloads on the go on every pass it cuts going
// north, into a tracked grain cart pulled alongside on its left, over the passes already cut.
// The cart holds two tankfuls; when full it runs to the grain truck waiting in the back
// headland and tips into it with its corner auger. The truck holds two cartloads; when full it
// rolls its tarp shut and drives to the yard: over the weighbridge, onto the receiving pit,
// opens its hopper gates, and comes back round by the farm road. Everything is planned once per
// harvest cycle against the combine's own timetable, so any farm time can be looked up.
// Real yields would make this take hours; the tankfuls are scaled so the round runs every few
// minutes, at true machine speeds.

const NORTH = -Math.PI / 2, SOUTH = Math.PI / 2, EAST = 0, WEST = Math.PI;
/** Unload on the go between these fractions of a northbound pass. */
const P0 = 0.18, P1 = 0.72;
/**
 * Where the cart takes up its lane to meet the combine: at the live block's south edge, on the strip
 * the combine has just cut, facing up the field, so the combine turns and comes up alongside it (as a
 * cart driver does). Where it leaves the lane at the north end. Where it waits in between: back on
 * ground cut earlier, well west of the combine's next passes, just inside the block. And on the last
 * trip of the cycle, south of the block, which grows back for the next cycle while the cart waits.
 */
const ZQ = passZ1 - 9, ZN = passZ0 + 10, ZS = passZ1 - 18, ZS_LAST = 80;
const UNLOADS = fieldA.passes / 2;
/** The combine's spout, unloading, in its own frame (behind the front axle, out to the left). */
const spoutLocal = (() => {
  const a = combine.auger;
  const l = a.len + 0.16;
  return { x: a.x + Math.cos(a.out) * l, z: a.z - Math.sin(a.out) * l };
})();
/** The cart's centre while it tips into the truck at spot n: its spout over the middle of the trailer. */
const cartAtTruck = (n: number) => ({ x: truckSpots[n].x + TRAILER_MID - cartSpout.x, z: truckSpots[n].z - cartSpout.z });
/** Which spot the truck is at for the cart's j-th trip to it (two loads at each). */
const spotFor = (j: number) => (j < 2 ? 0 : 1);

const smooth = (a: number, b: number, t: number) => {
  const x = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ramp = (a: number, b: number, t: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);

// ── the combine's unloads ────────────────────────────────────────────────────────────────
const unloads = Array.from({ length: UNLOADS }, (_, i) => {
  const k = i * 2;
  return { k, on: passTime(k, P0), off: passTime(k, P1), lane: passes[k].x + spoutLocal.z };
});
/** Where the cart's centre must be (under the spout) at farm time t during unload i. */
const syncZ = (i: number, t: number) => {
  const { k } = unloads[i];
  const front = passZ1 - ((t - passes[k].t0) / passes[k].dur) * (passZ1 - passZ0);
  return front + CUT_X - spoutLocal.x;
};

// ── the cart's round: one closed path through every unload and every trip to the truck ───
// The path is planned for the cart's centre, as it runs on the straights (where the
// unloading is timed); the tractor's articulation joint drives it CART_TONGUE ahead, and
// the cart itself trails behind the joint as a real trailer does (see outfitAt).
const cartPath = new Path({ x: unloads[0].lane, z: ZQ, h: NORTH });
const marks = unloads.map((u, i) => {
  const sQ = cartPath.length;
  cartPath.line(u.lane, ZN);
  let ret = Math.max(u.lane - 12, fieldA.x0 + 3.5);
  let sT = -1;
  if (i % 2 === 0) cartPath.to(ret, ZN, SOUTH, Math.min(6, (u.lane - ret) / 2));
  else {
    // full: west along the back of the cut passes, round, and up beside the truck
    const at = cartAtTruck(spotFor((i - 1) / 2));
    const zw = passZ0 + 1.5, r = (zw - at.z) / 2;
    cartPath.to(u.lane - 6, zw, WEST, 6).line(at.x - 2.3, zw).to(at.x - 2.3, at.z, EAST, r).line(at.x, at.z);
    sT = cartPath.length;
    // then on east and down a cut lane (one clear of the truck)
    ret = Math.max(ret, at.x + 14);
    cartPath.line(ret - 6, at.z).to(ret, at.z + 6, SOUTH, 6);
  }
  cartPath.line(ret, i === UNLOADS - 1 ? ZS_LAST : ZS);
  // where it waits for the combine to finish its pass and turn
  const sR = cartPath.length;
  const next = unloads[(i + 1) % UNLOADS];
  if (i < UNLOADS - 1) cartPath.to(next.lane, ZQ, NORTH, 7);
  // round to the first pass of the next cycle: along the south edge and up the side headland, clear of where the combine starts
  else cartPath.to(next.lane + 9, ZS_LAST + 8, WEST, 7).to(next.lane, ZS_LAST, NORTH, 8).line(next.lane, ZQ);
  return { sQ, sT, sR };
});

const V_CART = 5.5, V_LOADED = 4.2, V_MEET = 3.5, V_CUT = 1.8;
const sync = (i: number) => {
  const u = unloads[i], { sQ } = marks[i];
  return { tA: u.on - 8, tB: u.off + 3, sA: sQ + (ZQ - syncZ(i, u.on - 8)), sB: sQ + (ZQ - syncZ(i, u.off + 3)) };
};
const cartStart = sync(0).tA - Schedule.driveTime(sync(0).sA - marks[0].sQ, 0, V_MEET, V_CUT);
const cartSched = new Schedule(cartStart, 0);
/** The cart's trips to the truck: arrival time, auger out, grain running, auger home, away. */
const cartToTruck: { at: number; flow0: number; flow1: number; away: number }[] = [];
const late: string[] = [];
/** Leave the waiting spot (after unload j) in time to reach the lane at `t` and take it without a stop. */
const fromWait = (j: number, sLane: number, t: number) => {
  const tGo = t - Schedule.driveTime(sLane - marks[j].sR, 0, V_CART, 0);
  if (tGo < cartSched.t - 1e-6) late.push(`cart late off its wait after unload ${j} by ${(cartSched.t - tGo).toFixed(1)} s`);
  cartSched.waitUntil(tGo).drive(sLane, 0, V_CART, 0);
};
for (let i = 0; i < UNLOADS; i++) {
  const y = sync(i);
  const depart = y.tA - Schedule.driveTime(y.sA - marks[i].sQ, 0, V_MEET, V_CUT);
  if (i > 0) fromWait(i - 1, marks[i].sQ, depart);
  if (depart < cartSched.t - 1e-6) late.push(`cart late for unload ${i} by ${(cartSched.t - depart).toFixed(1)} s`);
  cartSched.waitUntil(depart).drive(y.sA, 0, V_MEET, V_CUT).ramp(y.sB, V_CUT, V_CUT);
  if (i % 2 === 0) cartSched.drive(marks[i].sR, V_CUT, V_CART, 0);
  else {
    cartSched.drive(marks[i].sT, V_CUT, V_LOADED, 0);
    const at = cartSched.t;
    cartToTruck.push({ at, flow0: at + 6, flow1: at + 31, away: at + 36 });
    cartSched.waitUntil(at + 36).drive(marks[i].sR, 0, V_CART, 0);
  }
}
// round the loop to the first unload of the next cycle
fromWait(UNLOADS - 1, cartPath.length, cartStart + CYCLE);
if (cartSched.t > cartStart + CYCLE + 1e-6) late.push(`cart round overruns the cycle by ${(cartSched.t - cartStart - CYCLE).toFixed(1)} s`);

// ── the truck's round: spot → main road → yard (weighbridge, pit) → farm road → back headland → the other spot ──
const [spotA, spotB] = truckSpots;
const truckPath = new Path({ x: spotA.x, z: spotA.z, h: WEST });
const marks2: { scale: number; pit: number; stop: number }[] = [];
for (const to of [spotB, spotA]) {
  truckPath.line(103, truckPath.end.z).to(95, spotA.z - 9, NORTH, 8).line(95, yardLane.z + 10).to(105, yardLane.z, EAST, 9);
  const scale = truckPath.line(yardLane.scaleX + 3.3, yardLane.z).length;
  const pit = truckPath.line(yardLane.pitX + 6, yardLane.z).length;
  truckPath.line(318, yardLane.z).to(340, yardLane.z + 22, SOUTH, 14).line(340, to.z - 12).to(328, to.z, WEST, 11).line(to.x, to.z);
  marks2.push({ scale, pit, stop: truckPath.length });
}

/** Each trip: when the tarp starts to close, leaves, stands on the pit, and is back at its next spot. */
const trips: { close: number; leave: number; pit: number; back: number }[] = [];
const truckStart = cartToTruck[1].away + 2;
const truckSched = new Schedule(truckStart, 0);
for (const [n, j] of [[0, 1], [1, 3]]) {
  const close = cartToTruck[j].away + 2, leave = close + 6;
  truckSched.waitUntil(leave).drive(marks2[n].scale, 0, 5.5, 0).wait(8).drive(marks2[n].pit, 0, 3.5, 0);
  const pit = truckSched.t;
  truckSched.wait(46).drive(marks2[n].stop, 0, 6, 0);
  trips.push({ close, leave, pit, back: truckSched.t });
}
// the truck must be back (tarp open) before the cart next comes to it
const nextCart = [cartToTruck[2].at, cartToTruck[0].at + CYCLE];
trips.forEach((tr, n) => tr.back + 6 > nextCart[n] && late.push(`truck back late for cart load ${n === 0 ? 2 : 0} by ${(tr.back + 6 - nextCart[n]).toFixed(1)} s`));
if (import.meta.env.DEV && late.length) console.warn("[farm logistics]", late.join("; "));

/** Map a time into the period that starts at t0. */
const within = (t: number, t0: number) => t0 + (((t - t0) % CYCLE) + CYCLE) % CYCLE;

// ── fill levels ───────────────────────────────────────────────────────────────────────────
/** One tankful as a share of the tank, and the rate it fills per metre cut (so each unload takes what two passes gave). */
const TANKFUL = 0.78, PER_M = (TANKFUL * UNLOADS) / (fieldA.passes * (passZ1 - passZ0));
const TANK0 = 0.86 - PER_M * P0 * (passZ1 - passZ0);

export type Logistics = {
  combine: { level: number; auger: number; flow: boolean };
  cart: { s: number; v: number; level: number; auger: number; flow: boolean };
  truck: { s: number; v: number; level: number; tarp: number; gates: number; flow: boolean };
};

export function logisticsAt(time: number): Logistics {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  // the combine: its tank fills as it cuts and empties into the cart
  const h = combineAt(t).harvest;
  const cutM = h.regrow > 0 ? fieldA.passes * (passZ1 - passZ0) : (h.passes + h.progress) * (passZ1 - passZ0);
  let level = TANK0 + PER_M * cutM, auger = 0, flow = false;
  for (const u of unloads) {
    level -= TANKFUL * ramp(u.on, u.off, t);
    auger = Math.max(auger, smooth(u.on - 7, u.on - 1, t) * (1 - smooth(u.off + 1, u.off + 7, t)));
    flow ||= t >= u.on && t <= u.off;
  }

  // the cart
  const tc = within(time, cartStart);
  const cs = cartSched.at(tc);
  let cartLevel = 0, cartAuger = 0, cartFlow = false;
  for (const u of unloads) cartLevel += 0.5 * ramp(within(u.on, cartStart), within(u.off, cartStart), tc);
  for (const c of cartToTruck) {
    cartLevel -= ramp(c.flow0, c.flow1, tc);
    cartAuger = Math.max(cartAuger, smooth(c.at, c.at + 6, tc) * (1 - smooth(c.flow1, c.away, tc)));
    cartFlow ||= tc >= c.flow0 && tc <= c.flow1;
  }

  // the truck
  const tt = within(time, truckStart);
  const ts = truckSched.at(tt);
  let truckLevel = 0, tarp = 0, gates = 0, truckFlow = false;
  for (const c of cartToTruck) truckLevel += 0.5 * ramp(within(c.flow0, truckStart), within(c.flow1, truckStart), tt);
  for (const tr of trips) {
    truckLevel -= ramp(tr.pit + 3, tr.pit + 42, tt);
    tarp = Math.max(tarp, smooth(tr.close, tr.close + 6, tt) * (1 - smooth(tr.back, tr.back + 6, tt)));
    gates = Math.max(gates, smooth(tr.pit, tr.pit + 2, tt) * (1 - smooth(tr.pit + 42, tr.pit + 44, tt)));
    truckFlow ||= tt >= tr.pit + 3 && tt <= tr.pit + 42;
  }
  return {
    combine: { level: THREE.MathUtils.clamp(level, 0, 1), auger, flow },
    cart: { s: cs.s % cartPath.length, v: cs.v, level: THREE.MathUtils.clamp(cartLevel, 0, 1), auger: cartAuger, flow: cartFlow },
    truck: { s: ts.s % truckPath.length, v: ts.v, level: THREE.MathUtils.clamp(truckLevel, 0, 1), tarp, gates, flow: truckFlow },
  };
}

/**
 * A trailer following its hitch: as the hitch moves along a sampled track, the trailer's axle
 * is pulled toward it, staying `len` behind (the tractrix). Walked twice round the closed
 * track, so the start of the loop is settled too. Returns the axle for each track sample.
 */
function trail(hx: Float32Array, hz: Float32Array, len: number, ax0: number, az0: number) {
  const n = hx.length;
  const ax = new Float32Array(n), az = new Float32Array(n);
  let x = ax0, z = az0;
  for (let lap = 0; lap < 2; lap++)
    for (let i = 0; i < n; i++) {
      const dx = hx[i] - x, dz = hz[i] - z, d = Math.hypot(dx, dz) || 1;
      x = hx[i] - (dx / d) * len;
      z = hz[i] - (dz / d) * len;
      ax[i] = x;
      az[i] = z;
    }
  return { ax, az };
}

const STEP = 0.25;
/** The outfit along the cart path, every 25 cm of joint travel: the tractor's rear-track centre and the cart's centre. */
const outfit = (() => {
  const n = Math.ceil(cartPath.length / STEP);
  const jx = new Float32Array(n), jz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = cartPath.point((i * STEP + CART_TONGUE) % cartPath.length);
    jx[i] = p.x;
    jz[i] = p.z;
  }
  const start = cartPath.point(0);
  const rear = trail(jx, jz, tractor.trackX, start.x, start.z + CART_TONGUE - tractor.trackX);
  // the drawbar pin rides on the rear half, behind the joint
  const hx = new Float32Array(n), hz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = jx[i] - rear.ax[i], dz = jz[i] - rear.az[i], d = Math.hypot(dx, dz) || 1;
    hx[i] = jx[i] + (dx / d) * tractor.hitchX;
    hz[i] = jz[i] + (dz / d) * tractor.hitchX;
  }
  const cartC = trail(hx, hz, cart.hitchX, start.x, start.z);
  return { n, jx, jz, rx: rear.ax, rz: rear.az, hx, hz, cx: cartC.ax, cz: cartC.az };
})();

const lerpAt = (arr: Float32Array, i: number, f: number, n: number) => arr[i] + (arr[(i + 1) % n] - arr[i]) * f;
const unit = (x: number, z: number) => {
  const d = Math.hypot(x, z) || 1;
  return [x / d, z / d] as const;
};

/** The grain-cart outfit at cart-path distance s: the joint and the headings of the tractor's halves, the cart's centre and heading. */
export function outfitAt(s: number) {
  const o = outfit;
  const u = (((s % cartPath.length) + cartPath.length) % cartPath.length) / STEP;
  const i = Math.floor(u) % o.n, f = u - Math.floor(u);
  const jx = lerpAt(o.jx, i, f, o.n), jz = lerpAt(o.jz, i, f, o.n);
  const ahead = cartPath.point((s + CART_TONGUE + tractor.trackX) % cartPath.length);
  const front = unit(ahead.x - jx, ahead.z - jz);
  const rear = unit(jx - lerpAt(o.rx, i, f, o.n), jz - lerpAt(o.rz, i, f, o.n));
  const cx = lerpAt(o.cx, i, f, o.n), cz = lerpAt(o.cz, i, f, o.n);
  const cd = unit(lerpAt(o.hx, i, f, o.n) - cx, lerpAt(o.hz, i, f, o.n) - cz);
  return { jx, jz, front, rear, cx, cz, cart: cd };
}

/** The truck: the tractor unit drives the path with its fifth wheel on it; the trailer trails from the kingpin. */
const rig = (() => {
  const n = Math.ceil(truckPath.length / STEP);
  const kx = new Float32Array(n), kz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = truckPath.point(i * STEP);
    kx[i] = p.x;
    kz[i] = p.z;
  }
  const start = truckPath.point(0);
  const t = trail(kx, kz, TRAILER_AXLE, start.x + TRAILER_AXLE, start.z);
  return { n, kx, kz, ax: t.ax, az: t.az };
})();

export function truckAt(s: number) {
  const r = rig;
  const u = (((s % truckPath.length) + truckPath.length) % truckPath.length) / STEP;
  const i = Math.floor(u) % r.n, f = u - Math.floor(u);
  const kx = lerpAt(r.kx, i, f, r.n), kz = lerpAt(r.kz, i, f, r.n);
  const ahead = truckPath.point((s + truck.frontAxle) % truckPath.length);
  return { kx, kz, unit: unit(ahead.x - kx, ahead.z - kz), trailer: unit(kx - lerpAt(r.ax, i, f, r.n), kz - lerpAt(r.az, i, f, r.n)) };
}

export { cartPath, truckPath };
/** For checks: the plan's problems (empty when every hand-off is on time). */
export const planIssues = late;
/** The farm time the page opens at: the cart pulling up to the combine on pass 0, in the hero shot. */
export const OPENING_T = unloads[0].on - 16;
/** Key moments of the cycle, for scripted views: the first unload on the go, the first tip into the truck, the first dump at the pit. */
export const moments = { unload: unloads[0].on, toTruck: cartToTruck[0].flow0, pit: trips[0].pit };
