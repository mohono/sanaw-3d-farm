// Routes for the machines that drive about the farm: a path is a chain of straights and
// Dubins curves (the shortest drive between two poses for a machine with a minimum turning
// radius, forward only), sampled every half metre; a schedule says where along its path a
// machine is at any farm time, as a list of waits and drives with smooth speed changes. Both
// are built once, so any moment can be looked up directly.

export type Pose = { x: number; z: number; /** heading, radians, atan2(dz, dx) */ h: number };
const TAU = Math.PI * 2;
const mod = (a: number) => ((a % TAU) + TAU) % TAU;
const STEP = 0.5;

type Seg = "L" | "S" | "R";
const WORDS: Seg[][] = [["L", "S", "L"], ["R", "S", "R"], ["L", "S", "R"], ["R", "S", "L"], ["R", "L", "R"], ["L", "R", "L"]];

/** The three segment lengths (in turning radii) of each Dubins word, or null where it has no solution. */
function words(a: number, b: number, d: number): ([number, number, number] | null)[] {
  const sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b), cab = Math.cos(a - b);
  const out: ([number, number, number] | null)[] = [];
  {
    const p2 = 2 + d * d - 2 * cab + 2 * d * (sa - sb);
    if (p2 < 0) out.push(null);
    else {
      const t1 = Math.atan2(cb - ca, d + sa - sb);
      out.push([mod(-a + t1), Math.sqrt(p2), mod(b - t1)]);
    }
  }
  {
    const p2 = 2 + d * d - 2 * cab + 2 * d * (sb - sa);
    if (p2 < 0) out.push(null);
    else {
      const t1 = Math.atan2(ca - cb, d - sa + sb);
      out.push([mod(a - t1), Math.sqrt(p2), mod(-b + t1)]);
    }
  }
  {
    const p2 = -2 + d * d + 2 * cab + 2 * d * (sa + sb);
    if (p2 < 0) out.push(null);
    else {
      const p = Math.sqrt(p2);
      const t2 = Math.atan2(-ca - cb, d + sa + sb) - Math.atan2(-2, p);
      out.push([mod(-a + t2), p, mod(-mod(b) + t2)]);
    }
  }
  {
    const p2 = d * d - 2 + 2 * cab - 2 * d * (sa + sb);
    if (p2 < 0) out.push(null);
    else {
      const p = Math.sqrt(p2);
      const t2 = Math.atan2(ca + cb, d - sa - sb) - Math.atan2(2, p);
      out.push([mod(a - t2), p, mod(b - t2)]);
    }
  }
  {
    const tmp = (6 - d * d + 2 * cab + 2 * d * (sa - sb)) / 8;
    if (Math.abs(tmp) > 1) out.push(null);
    else {
      const p = mod(TAU - Math.acos(tmp));
      const t = mod(a - Math.atan2(ca - cb, d - sa + sb) + mod(p / 2));
      out.push([t, p, mod(a - b - t + mod(p))]);
    }
  }
  {
    const tmp = (6 - d * d + 2 * cab + 2 * d * (-sa + sb)) / 8;
    if (Math.abs(tmp) > 1) out.push(null);
    else {
      const p = mod(TAU - Math.acos(tmp));
      const t = mod(-a - Math.atan2(ca - cb, d + sa - sb) + p / 2);
      out.push([t, p, mod(mod(b) - a - t + mod(p))]);
    }
  }
  return out;
}

/** Points along the shortest forward drive from pose p to pose q with turning radius r (excluding p itself). */
export function dubins(p: Pose, q: Pose, r: number): Pose[] {
  const dx = q.x - p.x, dz = q.z - p.z;
  const d = Math.hypot(dx, dz) / r;
  const th = mod(Math.atan2(dz, dx));
  const a = mod(p.h - th), b = mod(q.h - th);
  let best = -1, bestLen = Infinity;
  const snap = (v: number) => (v > TAU - 1e-6 ? 0 : v);
  words(a, b, d).forEach((w, i) => {
    const len = w ? snap(w[0]) + w[1] + snap(w[2]) : Infinity;
    if (len < bestLen) (bestLen = len), (best = i);
  });
  // an exact turn can come out as a full circle (2π instead of 0) from rounding: snap those away
  // (arcs only: a straight longer than 2π turning radii is just a long straight)
  const segs = words(a, b, d)[best]!.map((v, k) => (WORDS[best][k] !== "S" && v > TAU - 1e-6 ? 0 : v));
  const out: Pose[] = [];
  let { x, z, h } = p;
  WORDS[best].forEach((type, k) => {
    const len = segs[k] * r;
    const n = Math.max(1, Math.ceil(len / STEP));
    const ds = len / n;
    for (let i = 0; i < n; i++) {
      if (type === "S") {
        x += Math.cos(h) * ds;
        z += Math.sin(h) * ds;
      } else {
        const sgn = type === "L" ? 1 : -1;
        const h1 = h + (sgn * ds) / r;
        // exact arc step
        x += sgn * r * (Math.sin(h1) - Math.sin(h));
        z += sgn * r * (Math.cos(h) - Math.cos(h1));
        h = h1;
      }
      out.push({ x, z, h });
    }
  });
  return out;
}

/** A drivable path: points every ~0.5 m with the distance along it to each. */
export class Path {
  x: number[] = [];
  z: number[] = [];
  s: number[] = [];
  private h = 0;

  constructor(start: Pose) {
    this.push(start.x, start.z);
    this.h = start.h;
  }
  get length() {
    return this.s[this.s.length - 1];
  }
  get end(): Pose {
    const n = this.x.length;
    return { x: this.x[n - 1], z: this.z[n - 1], h: this.h };
  }
  private push(x: number, z: number) {
    const n = this.x.length;
    this.s.push(n ? this.s[n - 1] + Math.hypot(x - this.x[n - 1], z - this.z[n - 1]) : 0);
    this.x.push(x);
    this.z.push(z);
  }
  /** Straight ahead to (x, z) (the heading becomes the direction of travel). */
  line(x: number, z: number) {
    const e = this.end;
    const len = Math.hypot(x - e.x, z - e.z);
    const n = Math.max(1, Math.ceil(len / STEP));
    for (let i = 1; i <= n; i++) this.push(e.x + ((x - e.x) * i) / n, e.z + ((z - e.z) * i) / n);
    if (len > 1e-6) this.h = Math.atan2(z - e.z, x - e.x);
    return this;
  }
  /** Drive on to the pose (x, z, h), turning no tighter than radius r. */
  to(x: number, z: number, h: number, r: number) {
    for (const p of dubins(this.end, { x, z, h }, r)) this.push(p.x, p.z);
    this.h = h;
    return this;
  }
  /** Position and unit heading at distance s along (clamped to the ends; the heading looks ±1.5 m either side). */
  at(s: number) {
    const L = this.length;
    s = Math.min(L, Math.max(0, s));
    const p = this.point(s);
    const a = this.point(Math.max(0, s - 1.5)), b = this.point(Math.min(L, s + 1.5));
    let fx = b.x - a.x, fz = b.z - a.z;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len;
    fz /= len;
    return { x: p.x, z: p.z, fx, fz };
  }
  point(s: number) {
    let lo = 0, hi = this.s.length - 1;
    if (s <= 0) return { x: this.x[0], z: this.z[0] };
    if (s >= this.s[hi]) return { x: this.x[hi], z: this.z[hi] };
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.s[m] <= s) lo = m;
      else hi = m;
    }
    const f = (s - this.s[lo]) / (this.s[hi] - this.s[lo] || 1);
    return { x: this.x[lo] + (this.x[hi] - this.x[lo]) * f, z: this.z[lo] + (this.z[hi] - this.z[lo]) * f };
  }
}

/** One stretch of a schedule: from (t0, s0) to (t1, s1), speed changing linearly from v0 to v1 (a wait if s0 = s1). */
type Leg = { t0: number; t1: number; s0: number; s1: number; v0: number; v1: number };

/** When a machine is where along its path. */
export class Schedule {
  legs: Leg[] = [];
  t: number;
  s: number;
  constructor(t0: number, s0 = 0) {
    this.t = t0;
    this.s = s0;
  }
  /** Stand still until time t. */
  waitUntil(t: number) {
    if (t > this.t + 1e-6) this.legs.push({ t0: this.t, t1: t, s0: this.s, s1: this.s, v0: 0, v1: 0 });
    this.t = Math.max(this.t, t);
    return this;
  }
  wait(dt: number) {
    return this.waitUntil(this.t + dt);
  }
  /** Drive on to path distance s, speed going linearly from v0 to v1. */
  ramp(s: number, v0: number, v1: number) {
    const L = s - this.s;
    if (L <= 1e-6) return this;
    const dt = (2 * L) / (v0 + v1);
    this.legs.push({ t0: this.t, t1: this.t + dt, s0: this.s, s1: s, v0, v1 });
    this.t += dt;
    this.s = s;
    return this;
  }
  /** How long `drive` would take. */
  static driveTime(L: number, vIn: number, v: number, vOut: number, acc = 0.8) {
    const la = Math.min(L / 2, Math.abs(v * v - vIn * vIn) / (2 * acc)), lb = Math.min(L / 2, Math.abs(v * v - vOut * vOut) / (2 * acc));
    return (2 * la) / (vIn + v) + (L - la - lb) / v + (2 * lb) / (v + vOut);
  }
  /** Drive on to s: speed up from vIn to v, cruise, slow to vOut by the end. */
  drive(s: number, vIn: number, v: number, vOut: number, acc = 0.8) {
    const L = s - this.s;
    const la = Math.min(L / 2, Math.abs(v * v - vIn * vIn) / (2 * acc)), lb = Math.min(L / 2, Math.abs(v * v - vOut * vOut) / (2 * acc));
    return this.ramp(this.s + la, vIn, v)
      .ramp(s - lb, v, v)
      .ramp(s, v, vOut);
  }
  /** Path distance and speed at time t (before the first leg: its start; after the last: its end). */
  at(t: number) {
    const L = this.legs;
    if (!L.length || t <= L[0].t0) return { s: L.length ? L[0].s0 : this.s, v: 0 };
    let lo = 0, hi = L.length - 1;
    if (t >= L[hi].t1) return { s: L[hi].s1, v: 0 };
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (L[m].t0 <= t) lo = m;
      else hi = m - 1;
    }
    const g = L[lo];
    if (g.s1 === g.s0) return { s: g.s0, v: 0 };
    const tau = t - g.t0, a = (g.v1 - g.v0) / (g.t1 - g.t0);
    return { s: g.s0 + g.v0 * tau + 0.5 * a * tau * tau, v: g.v0 + a * tau };
  }
}
