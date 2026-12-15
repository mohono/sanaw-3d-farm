import { rng } from "../land/Wheat";
import { barns, calfPens, cutaways, grazing, hives, paddocks, shadeTrees, sheepField, sheepShelter, trough } from "./layout";

// All paths are functions of farm time, including pauses and backwards seeks.
export function beeAt(i: number, t: number) {
  const [hx, hz] = hives[i % hives.length],
    phase = t * (0.95 + 0.08 * (i % 9)) + i * 4.73;
  const u = (1 - Math.cos(phase)) / 2,
    wave = Math.sin(phase);
  return {
    x: hx + 0.85 * wave + 0.24 * Math.sin(phase * 5 + i),
    y: 0.38 + 1.18 * wave * wave + 0.08 * Math.sin(phase * 9),
    z: hz + 0.38 + u * 1.94 + wave * 0.29,
  };
}

export const feedLines = cutaways.map(({ z0 }) => [2, 6, 10, 14].map((offset) => z0 + offset));
const tau = Math.PI * 2;

// Four hens share each stretch of feeder. They can pass on opposite sides
// of their path, with adjacent groups moving at independent speeds.
export const flocks = cutaways.map((cutaway, house) =>
  feedLines[house].flatMap((line) =>
    Array.from({ length: 64 }, (_, i) => {
      const group = Math.floor(i / 8),
        side = i % 2 ? 1 : -1;
      const seed = line * 7.31 + group * 2.37 + side * 4.73;
      return {
        line,
        side,
        canFly: (i + house + line + group) % 4 === 0,
        x: cutaway.x0 + 2.4 + group * 3.6,
        phase: seed + ((Math.floor(i / 2) % 4) * tau) / 4,
        rate: (0.44 + 0.11 * Math.sin(seed)) * (Math.cos(seed * 3) < 0 ? -1 : 1),
      };
    }),
  ),
);

export function henAt(h: (typeof flocks)[number][number], t: number) {
  const phase = t * h.rate + h.phase;
  const speed = 1 + 0.48 * Math.cos(2 * phase + h.phase);
  // Once every few laps, lift off on the long side away from the feed rail.
  const laps = 2 + (Math.floor(Math.abs(h.phase)) % 3);
  const cycle = tau * laps;
  const offset = phase - Math.PI / 2;
  const dt = (offset - cycle * Math.round(offset / cycle)) / h.rate;
  const duration = 0.73 + 0.15 * Math.sin(h.phase);
  const progress = dt / duration + 0.5;
  // Push off along the feeder and ease back into the walking path after landing.
  const push = h.canFly && Math.abs(dt) < 2 * duration ? 0.55 * Math.sign(h.rate) * (progress - 0.5) * Math.exp(-4 * (progress - 0.5) ** 2) : 0;
  const a = phase + 0.24 * Math.sin(2 * phase + h.phase) + push;
  const u = Math.cos(a),
    v = Math.sin(a);
  const airborne = h.canFly && progress > 0 && progress < 1;
  const wing = airborne ? Math.sin(Math.PI * progress) : 0;
  const lift = airborne ? 4.905 * duration * duration * progress * (1 - progress) : 0;
  const crouch = h.canFly ? Math.max(0, 1 - Math.abs(Math.abs(dt) - duration / 2 - 0.08) / 0.08) : 0;
  const resting = !airborne && speed < 0.64 && v > 0;
  return {
    x: h.x + 1.39 * u,
    z: h.line + h.side * (1.01 + 0.49 * v),
    yaw: Math.atan2(-h.side * h.rate * 0.49 * u, -h.rate * 1.39 * v),
    resting,
    lift,
    crouch,
    wing,
    flap: wing * (0.25 + 1.05 * Math.sin(tau * (4 * progress + 0.1))),
    pitch: wing * 0.38 * (1 - 2 * progress),
    step: resting ? 0 : Math.sin(a * 22) * Math.min(1, speed * 0.8),
    peck: v < -0.5 ? 0.5 + 0.5 * Math.sin(phase * 17) : 0,
  };
}

type Grazer = { x: number; z: number; phase: number; radius: number; heading: number; burst?: { center: number; gain: number } };
type Cow = Grazer & {
  area: "pasture" | "feed" | "water" | "calf" | "pen";
};
export const herd: Cow[] = [];
const random = rng(764);
function cow(area: Cow["area"], x: number, z: number, radius = 0, heading = -Math.PI / 2) {
  herd.push({ x, z, area, radius, heading, phase: random() * Math.PI * 2 });
}

// Vary the pace, bend and direction of each route. The tangent also drives
// the heading and the leg swing, so a cow slows to graze before walking on.
const period = 64;
// Gain a few seconds on a straight stretch, then ease back to grazing.
// Offset and velocity agree at the ends of the cycle, including on rewind.
function roam(c: Grazer, t: number) {
  let pace = 1;
  if (c.burst) {
    const { center, gain } = c.burst;
    const dt = t - center - period * Math.round((t - center) / period);
    const u = Math.max(-1, Math.min(1, dt / 1.6));
    t += gain * (u * (1.5 - 0.5 * u * u) - (2 * dt) / period);
    pace += gain * ((1.5 / 1.6) * (1 - u * u) - 2 / period);
  }
  const p = (t * tau) / period + c.phase;
  const turn = c.phase < Math.PI ? 1 : -1;
  const a = p + 0.27 * Math.sin(2 * p + c.phase) + 0.08 * Math.sin(3 * p);
  const rate = ((1 + 0.54 * Math.cos(2 * p + c.phase) + 0.24 * Math.cos(3 * p)) * tau) / period;
  const bend = 2 * a + c.heading;
  const u = c.radius * Math.cos(a);
  const v = turn * c.radius * (0.75 * Math.sin(a) + 0.18 * Math.sin(bend));
  const du = -c.radius * Math.sin(a);
  const dv = turn * c.radius * (0.75 * Math.cos(a) + 0.36 * Math.cos(bend));
  const cos = Math.cos(c.heading),
    sin = Math.sin(c.heading);
  return {
    x: c.x + u * cos + v * sin,
    z: c.z - u * sin + v * cos,
    yaw: c.heading + Math.atan2(-dv, du),
    speed: Math.hypot(du, dv) * rate * pace,
    gait: Math.round(c.radius * 3.8) * a,
  };
}

// Reserve positions at successive times, so cows can use the same ground
// at different moments. The route repeats exactly, including after a seek.
function placeGrazers(kind: "sheep" | "pasture", count: number) {
  const wool = kind === "sheep";
  const field = wool ? { ...sheepField, x0: 362, z0: sheepShelter.z1 + 4 } : grazing;
  const clearance = wool ? 2 : 3.85;
  const paths: Grazer[] = [];
  const samples = Array.from({ length: period * 2 }, () => [] as { x: number; z: number }[]);
  for (let attempt = 0; paths.length < count && attempt < 8000; attempt++) {
    const radius = wool ? 3.2 + random() * 3.5 : 4.8 + random() * 5.2;
    const margin = (wool ? 2 : 4) + radius;
    const x = field.x0 + margin + random() * (field.x1 - field.x0 - 2 * margin);
    const z = field.z0 + margin + random() * (field.z1 - field.z0 - 2 * margin);
    const c: Grazer = { x, z, radius, heading: random() * tau, phase: random() * tau };
    // Only occasionally break into a run, and avoid the tightest turns.
    if (random() < (wool ? 0.65 : 0.48))
      for (let j = 0; j < (wool ? 4 : 1) && !c.burst; j++) {
        const center = random() * period;
        const { speed, yaw } = roam(c, center);
        const turn = Math.cos(yaw - roam(c, center + 2).yaw);
        if (speed > (wool ? 0.52 : 0.72) && turn > 0.94) {
          const target = (wool ? 2.85 : 3.4) + random() * 0.45;
          c.burst = { center, gain: (target / speed - 1) / (1.5 / 1.6 - 2 / period) };
        }
      }
    const path = [];
    for (let i = 0; i < samples.length; i++) {
      const { x, z } = roam(c, i / 2);
      if (shadeTrees.some(([tx, tz]) => (tx - x) ** 2 + (tz - z) ** 2 < 3.6 ** 2)) break;
      if (samples[i].some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < clearance ** 2)) break;
      path.push({ x, z });
    }
    if (path.length !== samples.length) continue;
    paths.push(c);
    path.forEach((point, i) => samples[i].push(point));
  }
  return paths;
}
for (const c of placeGrazers("pasture", 120)) herd.push({ ...c, area: "pasture" });

export function sheepAt(c: Grazer, t: number) {
  const path = roam(c, t);
  const run = Math.min(1, Math.max(0, (path.speed - 1.05) / 1.35));
  const stride = Math.min(1, path.speed / 0.58);
  const gait = path.gait + Math.round(c.radius * 1.4) * ((t * tau) / period + c.phase);
  const grazing = Math.max(0, 1 - path.speed / 0.52);
  return {
    x: path.x,
    z: path.z,
    yaw: path.yaw,
    run,
    nod: 0.12 + grazing * 1.25 + 0.08 * Math.sin(t * 2.65 + c.phase),
    step: stride * Math.sin(gait),
    bounce: run * 0.09 * Math.sin(gait) ** 2,
  };
}

// Keep each feeding place between the rail posts. The open pens face the yard.
for (const b of barns) for (let x = b.x0 + 3; x <= b.x1 - 3; x += 2) cow("feed", x, b.z1 - 3.23);
for (const pen of paddocks) {
  // Allow for the width of the body when two animals take a step toward each other.
  const end = herd.length + 20;
  for (let attempt = 0; herd.length < end && attempt < 2000; attempt++) {
    const x = pen.x0 + 2.4 + random() * (pen.x1 - pen.x0 - 4.8);
    const z = pen.z0 + 2.4 + random() * (pen.z1 - pen.z0 - 4.8);
    const heading = random() * tau;
    if (
      herd.some((c) => {
        if (c.area !== "pen") return false;
        const dx = x - c.x,
          dz = z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.55) return true;
        const along = (angle: number) => Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) / d;
        return d < 2.2 + 1.1 * (along(heading) + along(c.heading));
      })
    )
      continue;
    cow("pen", x, z, 0, heading);
  }
}
for (let i = 0; i < 6; i++) cow("water", trough.x0 + 1 + i * 1.8, trough.z - 1.15);
for (const x of calfPens) {
  const offset = random() * tau;
  for (let i = 0; i < 3; i++) cow("calf", x, 277, 1.65, offset + (i * tau) / 3);
}

export const sheep = placeGrazers("sheep", 48);

export function cowAt(c: Cow, t: number) {
  const phase = t * (0.36 + 0.08 * Math.sin(c.phase)) + c.phase;
  let { x, z, heading: yaw } = c;
  let stride, gait, grazing;
  let run = 0;
  if (c.area === "pasture") {
    const path = roam(c, t);
    ({ x, z, yaw, gait } = path);
    run = Math.min(1, Math.max(0, (path.speed - 1.6) / 1.5));
    stride = Math.min(1, path.speed / 0.85);
    grazing = (1 - stride) ** 2;
  } else if (c.area === "calf") {
    const a = t * 0.29 + c.heading + 0.33 * Math.sin(phase * 1.8);
    x += c.radius * Math.cos(a);
    z += 2.3 * Math.sin(a);
    yaw = Math.atan2(-2.3 * Math.cos(a), -c.radius * Math.sin(a));
    stride = 0.65 + 0.35 * Math.cos(phase * 1.8);
    gait = 12 * a;
    grazing = 0.5 * (1 - stride);
  } else {
    // Short steps around the pen, or back from a feeder to lift the head.
    const pen = c.area === "pen";
    const reach = pen ? 0.78 : c.area === "feed" ? 0.85 : 0.55;
    const advance = reach * (Math.cos(phase) - (pen ? 0 : 1));
    x += advance * Math.cos(yaw);
    z -= advance * Math.sin(yaw);
    yaw += (pen ? 0.64 : 0.12) * Math.sin(phase + c.phase);
    stride = Math.abs(Math.sin(phase)) * 0.53;
    gait = advance * 7;
    grazing = pen ? 0.45 + 0.27 * Math.sin(phase) : 0.29 * (1 + Math.cos(phase));
  }
  return {
    x,
    z,
    yaw,
    run,
    bounce: run * 0.105 * Math.sin(gait) ** 2,
    nod: 0.13 + grazing * (1.04 + Math.sin(phase * 6) * 0.055) - 0.12 * Math.pow(Math.max(0, Math.sin(phase)), 6),
    step: stride * Math.sin(gait),
  };
}
