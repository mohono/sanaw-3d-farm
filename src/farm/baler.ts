import { fieldA, passWidth, passX0, passZ0, passZ1 } from "./layout";
import { logisticsAt, outfitAt, truckAt } from "./logistics";
import { Path, Schedule } from "../kit/path";
import { combineAt, CYCLE, passes, REGROW_START } from "./route";
import { rowTractor } from "./tractorModel";

// The straw chain's last link: a tractor and round baler picking up the combine's windrows,
// working the passes four behind it, in the combine's own order and direction. Each
// windrow makes three bales; at each the baler stops, wraps the bale in net, opens its tailgate
// and rolls the bale out onto the stubble. It waits on the front stubble until the combine is
// three passes in, and goes back there before the block grows back (whatever it has not
// reached by then stays in the windrow). Planned once per cycle, like the rest of the harvest,
// against everyone else's timetable: before each stretch it checks that the grain cart, the
// truck and the combine are clear of where it is about to drive, and waits if they are not.

/** The baler: drawbar length (hitch to axle), the pickup ahead of the axle, the tailgate behind it. */
export const baler = { tongue: 4.3, pickupX: 1.35, backX: -2.05, frontX: 1.95, half: 1.42, chamberY: 1.35, baleR: 0.75, baleLen: 1.2 };
/** How far the pickup trails the tractor's rear axle (on a straight). */
const LAG = -rowTractor.hitchX + baler.tongue - baler.pickupX;
const V_BALE = 2.6, V_TURN = 1.5, V_ROAD = 3.8;
/**
 * Where along each windrow its bales land (shares of its length): the last short of the back
 * end, which the grain cart crosses on its way to the truck. A bale comes to rest DROP_BEHIND
 * behind the tractor's rear axle (hitch, drawbar, the baler, the roll out over the kicker).
 */
const BALE_AT = [0.3, 0.63, 0.95], WRAP = 10, DROP_AT = 6.5;
const DROP_BEHIND = -rowTractor.hitchX + baler.tongue - (baler.backX - baler.baleR - 0.15);
const NORTH = -Math.PI / 2, SOUTH = Math.PI / 2, EAST = 0;
/** Where it waits between rounds: on last week's stubble at the east end, north of the plough's land and clear of the grain cart's lanes, facing east. */
export const balerHome = { x: 306, z: 84 };

const passX = (k: number) => passX0 + (k + 0.5) * passWidth;
const north = (k: number) => k % 2 === 0;
/** The tractor's straight along windrow k: from where the pickup meets the windrow's start to where it leaves its end. */
const rowEnds = (k: number) => {
  const zIn = north(k) ? passZ1 + LAG + 2 : passZ0 - LAG - 2, zOut = north(k) ? passZ0 - LAG - 1 : passZ1 + LAG + 1;
  return { zIn, zOut };
};

// ── footprints, for the clearance checks ───────────────────────────────────────────────
type Box = { cx: number; cz: number; fx: number; fz: number; hl: number; hw: number };
const obb = (x: number, z: number, fx: number, fz: number, a0: number, a1: number, w: number): Box => ({ cx: x + (fx * (a0 + a1)) / 2, cz: z + (fz * (a0 + a1)) / 2, fx, fz, hl: (a1 - a0) / 2, hw: w });
const gap = (A: Box, B: Box) => {
  let g = -Infinity;
  const corners = (b: Box) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => [b.cx + b.fx * b.hl * u + b.fz * b.hw * v, b.cz + b.fz * b.hl * u - b.fx * b.hw * v]);
  const ca = corners(A), cb = corners(B);
  for (const b of [A, B])
    for (const [ax, az] of [[b.fx, b.fz], [b.fz, -b.fx]]) {
      const pa = ca.map(([x, z]) => x * ax + z * az), pb = cb.map(([x, z]) => x * ax + z * az);
      g = Math.max(g, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
    }
  return g;
};
/** Everyone else's footprint at farm time t. */
function others(t: number): Box[] {
  const c = combineAt(t), lg = logisticsAt(t), o = outfitAt(lg.cart.s), tr = truckAt(lg.truck.s);
  return [
    obb(c.x, c.z, c.fx, c.fz, -5.8, 1.3, 1.95),
    obb(c.x, c.z, c.fx, c.fz, 3.2, 5.7, 6.25),
    obb(o.cx, o.cz, o.cart[0], o.cart[1], -3.3, 3.2, 1.95),
    obb(o.jx, o.jz, o.front[0], o.front[1], 0, 4.9, 1.92),
    obb(o.jx, o.jz, o.rear[0], o.rear[1], -4.2, 0, 1.92),
    obb(tr.kx, tr.kz, tr.unit[0], tr.unit[1], -1.6, 5.45, 1.25),
    obb(tr.kx, tr.kz, tr.trailer[0], tr.trailer[1], -11.9, 0.9, 1.25),
  ];
}

// ── the route: home, every windrow in turn with a loop turn between, home again ─────────────
const path = new Path({ x: balerHome.x, z: balerHome.z, h: EAST });
type Row = { k: number; sIn: number; sOut: number };
const rows: Row[] = [];
{
  const first = rowEnds(0);
  path.to(passX(0), first.zIn, NORTH, 7);
  for (let k = 0; k < fieldA.passes; k++) {
    const { zIn, zOut } = rowEnds(k);
    if (k > 0) path.to(passX(k), zIn, north(k) ? NORTH : SOUTH, passWidth / 2);
    const sIn = path.length;
    path.line(passX(k), zOut);
    rows.push({ k, sIn, sOut: path.length });
  }
}
/** The way home from the end of windrow k: (from the back) down the cut lane beside it; then across the front stubble. */
function homeFrom(k: number) {
  const p = new Path({ x: passX(k), z: rowEnds(k).zOut, h: north(k) ? NORTH : SOUTH });
  if (north(k)) p.to(passX(k) + passWidth / 2, passZ0 - LAG - 1, SOUTH, passWidth / 4).line(passX(k) + passWidth / 2, passZ1 + LAG + 3);
  p.to(balerHome.x - 14, balerHome.z, EAST, 7).line(balerHome.x, balerHome.z);
  return p;
}

// ── the tractor and baler along a path: the baler trails its hitch (tractrix) ─────────────
const STEP = 0.25;
function outfit(p: Path) {
  const n = Math.ceil(p.length / STEP) + 1;
  const rx = new Float32Array(n), rz = new Float32Array(n), bx = new Float32Array(n), bz = new Float32Array(n);
  const a0 = p.at(0);
  let x = a0.x - a0.fx * (-rowTractor.hitchX + baler.tongue), z = a0.z - a0.fz * (-rowTractor.hitchX + baler.tongue);
  for (let i = 0; i < n; i++) {
    const a = p.at(Math.min(p.length, i * STEP));
    rx[i] = a.x;
    rz[i] = a.z;
    const hx = a.x + a.fx * rowTractor.hitchX, hz = a.z + a.fz * rowTractor.hitchX;
    const dx = hx - x, dz = hz - z, d = Math.hypot(dx, dz) || 1;
    x = hx - (dx / d) * baler.tongue;
    z = hz - (dz / d) * baler.tongue;
    bx[i] = x;
    bz[i] = z;
  }
  return { p, n, rx, rz, bx, bz };
}
type Outfit = ReturnType<typeof outfit>;
const lerp = (a: Float32Array, u: number, n: number) => {
  const i = Math.min(n - 2, Math.max(0, Math.floor(u))), f = Math.min(1, Math.max(0, u - i));
  return a[i] + (a[i + 1] - a[i]) * f;
};
/** The outfit at path distance s: the tractor's rear axle and heading, the baler's axle and heading. */
function poseOn(o: Outfit, s: number) {
  const u = Math.min(o.p.length, Math.max(0, s)) / STEP;
  const a = o.p.at(s);
  const rx = lerp(o.rx, u, o.n), rz = lerp(o.rz, u, o.n), bx = lerp(o.bx, u, o.n), bz = lerp(o.bz, u, o.n);
  const hx = rx + a.fx * rowTractor.hitchX, hz = rz + a.fz * rowTractor.hitchX;
  const d = Math.hypot(hx - bx, hz - bz) || 1;
  return { x: rx, z: rz, fx: a.fx, fz: a.fz, bx, bz, bfx: (hx - bx) / d, bfz: (hz - bz) / d };
}
type Pose = ReturnType<typeof poseOn>;
const boxesOf = (q: Pose) => [obb(q.x, q.z, q.fx, q.fz, -1.6, rowTractor.wheelbase + 1.3, 1.35), obb(q.bx, q.bz, q.bfx, q.bfz, baler.backX - 0.1, baler.frontX, baler.half)];

// ── the timetable ───────────────────────────────────────────────────────────────────────
/** Would the outfit, driving this stretch from time t0 the way `sched` says, come within 1 m of anyone? */
function clear(o: Outfit, legs: Schedule["legs"]) {
  for (const g of legs)
    for (let t = g.t0; t <= g.t1; t += 0.5) {
      const tau = t - g.t0, acc = g.t1 > g.t0 ? (g.v1 - g.v0) / (g.t1 - g.t0) : 0;
      const s = g.s1 === g.s0 ? g.s0 : g.s0 + g.v0 * tau + 0.5 * acc * tau * tau;
      const mine = boxesOf(poseOn(o, s)), theirs = others(t);
      for (const a of mine) for (const b of theirs) if (gap(a, b) < 1) return false;
    }
  return true;
}
/** Add a stretch to the schedule, waiting first for as long as it takes to be clear (the wait itself must be clear too). */
function safely(o: Outfit, sched: Schedule, stretch: (s: Schedule) => void) {
  for (let delay = 0; delay < 240; delay += 2) {
    const trial = new Schedule(sched.t, sched.s);
    if (delay) trial.wait(delay);
    stretch(trial);
    if (clear(o, trial.legs)) {
      sched.legs.push(...trial.legs);
      sched.t = trial.t;
      sched.s = trial.s;
      return true;
    }
  }
  return false;
}

/** A bale on the stubble: where it came to rest, the baler's heading when it dropped it (its axis lies across that), when it landed. */
export type BaleDrop = { x: number; z: number; h: number; t: number; k: number };

/**
 * When windrow k may be started: once the combine has finished the pass three beyond it (the
 * grain cart's run back from its unload on the pass two beyond comes down the lane beside it).
 */
const ready = (k: number) => {
  const j = Math.min(fieldA.passes - 1, k + 3);
  return passes[j].t0 + passes[j].dur + 4;
};

/** The way home from the end of windrow k, timed from t, if it is clear and off the block before the regrow. */
function goHome(k: number, t: number) {
  const hp = homeFrom(k), ho = outfit(hp), hs = new Schedule(t, 0);
  if (!safely(ho, hs, (q) => q.drive(hp.length, 0, V_ROAD, 0))) return null;
  let off = hs.t;
  for (let tt = t; tt <= hs.t; tt += 0.5) {
    const q = poseOn(ho, hs.at(tt).s);
    if (q.z > passZ1 + 2 && q.bz > passZ1 + 2) {
      off = tt;
      break;
    }
  }
  return off <= REGROW_START - 5 ? { sched: hs, o: ho } : null;
}

/** The round: as many windrows as can be picked up with the way home still clear before the regrow. */
const plan = (() => {
  const o = outfit(path);
  const first = rows[0];
  const start = ready(0) - Schedule.driveTime(first.sIn, 0, V_ROAD, 0) - 8;
  const sched = new Schedule(start, 0);
  if (!safely(o, sched, (q) => q.drive(first.sIn, 0, V_ROAD, 0).waitUntil(ready(0)))) throw new Error("baler: cannot reach the first windrow");
  const bales: BaleDrop[] = [], stops: number[] = [];
  let done = 0, home: { sched: Schedule; o: Outfit } | null = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const keep = { legs: sched.legs.length, t: sched.t, s: sched.s, bales: bales.length, stops: stops.length };
    // the loop turn into it, and the wait at its start (checked together: standing there can be in the way too)
    let ok = i === 0 || safely(o, sched, (q) => q.drive(r.sIn, 0, V_TURN, 0).waitUntil(ready(r.k)));
    if (ok) {
      for (const f of BALE_AT) {
        // stop where the bale will land at this share of the windrow (it rolls out DROP_BEHIND behind the tractor)
        const sStop = r.sIn + 2 + LAG + DROP_BEHIND + f * (passZ1 - passZ0);
        ok = safely(o, sched, (q) => q.drive(sStop, 0, V_BALE, 0).wait(WRAP));
        if (!ok) break;
        const stopT = sched.t - WRAP, q = poseOn(o, sStop), back = baler.backX - baler.baleR - 0.15;
        stops.push(stopT);
        bales.push({ x: q.bx + q.bfx * back, z: q.bz + q.bfz * back, h: Math.atan2(q.bfz, q.bfx), t: stopT + DROP_AT + 1.2, k: r.k });
      }
      // the windrow's tail goes into the next bale
      if (ok) ok = safely(o, sched, (q) => q.drive(r.sOut, 0, V_BALE, 0));
    }
    const h = ok ? goHome(r.k, sched.t) : null;
    if (!h || h.sched.t > start + CYCLE - 30) {
      // this windrow does not fit: undo it and stop at the last one
      sched.legs.length = keep.legs;
      sched.t = keep.t;
      sched.s = keep.s;
      bales.length = keep.bales;
      stops.length = keep.stops;
      break;
    }
    done = i + 1;
    home = h;
  }
  if (!home) throw new Error("baler: no windrow fits the cycle");
  return { sched, o, home: { ...home, from: sched.t }, bales, stops, done, start };
})();
if (import.meta.env.DEV) console.info(`[farm baler] picks up ${plan.done} of ${fieldA.passes} windrows a round (${plan.bales.length} bales)`);

export const balerBales = plan.bales;
export const balerRows = plan.done;
/** For checks: the baler's footprint (tractor, baler) at farm time t. */
export function balerBoxes(time: number) {
  return boxesOf(balerAt(time).pose);
}

export type BalerState = {
  pose: Pose;
  /** speed (m/s) and distance driven (for the wheels) */
  v: number;
  s: number;
  /** picking up (pickup turning, chaff off it) */
  baling: boolean;
  /** 0–1: the tailgate opening; and how far the last bale has rolled out (0–1, or −1 none rolling) */
  gate: number;
  /** the windrows picked up so far this round, plus progress along the current one (for the ground mask) */
  baled: number;
};

const within = (t: number) => ((t % CYCLE) + CYCLE) % CYCLE;
export function balerAt(time: number): BalerState {
  const t = within(time);
  const P = plan;
  const H = P.home;
  let pose: Pose, v: number, s: number;
  if (t < H.from) {
    const a = P.sched.at(t);
    pose = poseOn(P.o, a.s);
    v = a.v;
    s = a.s;
  } else {
    const a = H.sched.at(t);
    pose = poseOn(H.o, a.s);
    v = a.v;
    s = path.length + a.s;
  }
  // the windrows picked up: whole ones, then how far the pickup is along the current one
  let baled = 0, baling = false;
  if (t >= P.start) {
    if (t >= H.from) baled = P.done;
    else
      for (let i = 0; i < P.done; i++) {
        const r = rows[i];
        if (s >= r.sOut) baled = i + 1;
        else {
          if (s > r.sIn) {
            const f = (s - r.sIn - 2) / (passZ1 - passZ0);
            baled = i + Math.min(1, Math.max(0, f));
            baling = f > 0 && f < 1 && v > 0.2;
          }
          break;
        }
      }
  }
  // the tailgate: opens after the net is on, the bale rolls out, it closes
  let gate = 0;
  for (const st of P.stops) {
    const d = t - st;
    if (d < 0) break;
    if (d < WRAP) gate = Math.max(gate, smooth01((d - (DROP_AT - 1.5)) / 1.5) * (1 - smooth01((d - (DROP_AT + 1.8)) / 1.4)));
  }
  return { pose, v, s, baling, gate, baled };
}
const smooth01 = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
