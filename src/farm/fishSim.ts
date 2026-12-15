import { MathUtils, Vector3 } from "three";
import { aerators, dock, pond, pondCentre, reservoir } from "./layout";
import { pondCycle, pondPhase } from "./pondSim";

export const tip = dock.x + dock.length;
const { sin, cos, sqrt, PI } = Math;
const { smoothstep, lerp } = MathUtils;
const tau = PI * 2;

// The four feeding grounds are relative to the dispenser. Other home ranges
// are relative to the pond centre, leaving channels between the paddlewheels.
const grounds = [
  [5, -11, 52], [10, -5, 46], [5, 9, 61], [10, 15, 41],
  [-10, -44, 44], [14, -43, 56], [44, -44, 39], [45, -12, 61],
  [17, -10, 57], [-12, -14, 43], [-43, -1, 50], [-34, 13, 50],
  [-45, 42, 38], [-11, 41, 62], [13, 31, 54], [44, 44, 46],
];

// Each throw fans out across one patch. Fish and pellets use the same impact
// coordinates so a bite can be replayed from any point on the farm clock.
const patches = [[4.1, -2.35], [7, -1.6], [4.1, 2.35], [7, 1.6]];
export const throws = [12, 12.62, 13.41, 13.96, 14.85, 15.36, 16.25, 16.94, 17.44, 18.37, 19.16, 19.75, 20.63, 21.46]
  .map((time, i) => {
    const [x, z] = patches[i % 4];
    return { time, x: tip + x + 0.57 * sin(i * 2.37), z: dock.z + z + 0.56 * cos(i * 4.1) };
  });
export const flight = 0.86;

function random(i: number) {
  const x = sin(i * 93.733 + 23.72) * 43758.5453;
  return x - Math.floor(x);
}

export const schools = grounds.map(([x, z, count], id) => {
  const local = id < patches.length;
  const n = random(id);
  return {
    id, count, local, phase: tau * n, rate: 0.095 + 0.054 * random(id + 100),
    x: (local ? tip : pondCentre.x) + x, z: (local ? dock.z : pondCentre.z) + z,
  };
});

export const population = schools.flatMap(s => Array.from({ length: s.count }, (_, k) => {
  const seed = s.id * 1000 + k * 10;
  const a = k * 2.39996, r = sqrt((k + 0.5) / s.count);
  // A few members break the surface together, others follow deeper.
  const possible = throws.filter((_, j) => j % patches.length === s.id);
  const bite = s.local ? possible[k % possible.length] : undefined;
  return {
    school: s.id, u: r * cos(a), v: r * sin(a), phase: random(seed) * tau,
    size: 0.62 + 0.53 * random(seed + 1), tone: random(seed + 2),
    depth: 0.23 + 0.55 * random(seed + 3), delay: 0.98 * random(seed + 4),
    rate: 0.58 + 0.39 * random(seed + 5), bite,
    impact: bite ? bite.time + flight + 0.16 + random(seed + 6) * 0.32 : 0,
    breaksSurface: k % 5 === 0, period: 10 + random(seed + 7) * 16,
  };
}));

export type Member = typeof population[number];
type Leader = { x: number; z: number; cos: number; sin: number; split: number };
export const makeLeaders = () => schools.map(() => ({ x: 0, z: 0, cos: 0, sin: 0, split: 0 }));

// Superimposed turns and a varying pace keep the schools off fixed circular lanes.
export function steer(leaders: Leader[], t: number) {
  for (const s of schools) {
    const a = s.phase + t * s.rate + 0.25 * sin(s.phase + t * 0.23);
    const b = 1.67 * a + s.phase, c = 1.53 * a - s.phase;
    const rx = s.local ? 1.8 : 6.4, rz = s.local ? 2.6 : 5.3;
    const h = leaders[s.id];
    h.x = s.x + rx * (sin(a) + 0.28 * cos(b));
    h.z = s.z + rz * (cos(a) + 0.35 * sin(c));
    const dx = rx * (cos(a) - 0.4676 * sin(b)), dz = rz * (0.5355 * cos(c) - sin(a));
    const norm = sqrt(dx * dx + dz * dz);
    h.cos = dx / norm;
    h.sin = dz / norm;
    h.split = smoothstep(sin(t * 0.25 + 2 * s.phase), 0.05, 0.98);
  }
}

// A gentle bend around a limit avoids a line of fish stuck on the edge.
const soften = (x: number) => x >= 1 ? x : 1 / (2 - x);
const inside = (x: number, min: number, max: number) => x < min + 1 ? min + soften(x - min) : max - soften(max - x);

export function swim(out: Vector3, fish: Member, leaders: Leader[], t: number, phase: number) {
  const h = leaders[fish.school], a = fish.phase + fish.rate * t;
  const burst = Math.max(0, sin(0.52 * a)) ** 6;
  const u = fish.u * 6.7 + 0.58 * sin(a) + 0.84 * burst;
  const v = fish.v * 3.15 + 0.45 * cos(0.72 * a) + Math.sign(fish.v) * h.split * 1.35;
  let x = h.x + u * h.cos - v * h.sin, z = h.z + u * h.sin + v * h.cos;
  let depth = fish.depth + 0.11 * sin(0.63 * a);
  if (fish.bite) {
    const [px, pz] = patches[fish.school];
    // The first fish to surface approach ahead of the main school so even the
    // earliest bites land in the fan of pellets.
    const approach = 10.8 + fish.school * 0.38 + fish.delay * 0.75;
    const arrive = fish.breaksSurface ? Math.min(approach, fish.impact - 4.3) : approach;
    const gather = smoothstep(phase, arrive, arrive + 4.3) * (1 - smoothstep(phase, 22 + fish.delay * 4, 36 + fish.delay * 3));
    const strike = (fish.breaksSurface ? 0.53 : 0.38) * smoothstep(phase, fish.impact - 1.35, fish.impact)
      * (1 - smoothstep(phase, fish.impact, fish.impact + 1.2));
    const tx = tip + px + fish.u * 1.91 + 0.47 * cos(a * 1.45);
    const tz = dock.z + pz + fish.v * 2.28 + 0.54 * sin(a * 1.3);
    x = lerp(x, lerp(tx, fish.bite.x, strike), gather);
    z = lerp(z, lerp(tz, fish.bite.z, strike), gather);
    depth = lerp(depth, 0.13 + fish.depth * 0.64 + 0.07 * sin(a * 2), gather);
  }
  // Match a few brief surface visits to the feeding pulses, and occasional
  // rises elsewhere. The same event times drive the ripples in Fish.
  if (fish.breaksSurface) {
    const elapsed = sinceRise(fish, t, phase);
    const period = fish.bite ? pondCycle : fish.period;
    const dt = Math.min(elapsed, period - elapsed);
    depth = lerp(0.055, depth, smoothstep(dt, 0, 0.72));
  }
  x = inside(x, pond.x0 + 2.5, pond.x1 - 2.5);
  z = inside(z, pond.z0 + 2.5, pond.z1 - 2.5);
  // Keep the entire fish beyond the pier tip, even in the middle of a turn.
  if (fish.bite) x = tip + 1 + soften(x - tip - 1);
  for (const rotor of aerators) {
    const dx = x - rotor.x, dz = z - rotor.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= 25) continue;
    const d = sqrt(d2) || 0.001;
    const scale = (4 + soften(d - 4)) / d;
    x = rotor.x + (d2 === 0 ? d : dx) * scale;
    z = rotor.z + dz * scale;
  }
  return out.set(x, reservoir.water - depth, z);
}

export function sinceRise(fish: Member, t: number, phase = pondPhase(t)) {
  return fish.bite ? MathUtils.euclideanModulo(phase - fish.impact, pondCycle)
    : MathUtils.euclideanModulo(t + fish.phase * 4, fish.period);
}
