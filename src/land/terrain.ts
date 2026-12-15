import { expansion, pads as animalPads } from "../animal/layout";
import { world } from "./config";
import { distToLine } from "./layout";
import { lake, lakeDist, river, riverFloor, riverWater } from "./world";
import { pads as farmPads } from "../farm/layout";
import { estatePads } from "../estate/layout";

const pads = [...farmPads, ...estatePads, ...(expansion ? animalPads : [])];

/** Smooth 2D value noise in [0, 1]. */
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Ground height at (x, z): the orchard, the greenhouse and the pivot are graded flat, the
 * neighbour's field east of the estate swells gently toward the back, and the land beyond
 * rolls softly into the haze.
 */
function naturalHeightAt(x: number, z: number) {
  // gentle swells everywhere near the farm
  const near = (fbm(x / 260 + 3, z / 260 + 9) - 0.5) * 5;
  // the neighbour's field beyond the farm road rises gently toward the back;
  // the wheat and the grain yard stay on the near-level ground in front of it
  const rise = smooth(330, 480, x) * smooth(260, -150, z) * 7;
  // the orchard, the greenhouse and Field B's pivot in front of them are graded flat
  const zx = Math.max(0, Math.max(-250 - x, x - 72)), zz = Math.max(0, Math.max(-200 - z, z - 320));
  const flat = 1 - smooth(0, 60, Math.hypot(zx, zz));
  // farther away: wider rolling land, then low hills
  const d = Math.hypot(x, z + 100);
  const rolling = d <= 500 ? 0 : smooth(500, 1200, d) * (fbm(x / 700, z / 700) - 0.45) * 22;
  // kept low so they stay under the photographed horizon line
  const hills = d <= 1400 ? 0 : smooth(1400, 2400, d) * fbm(x / 1100 + 7, z / 1100 + 3) * 24;
  return (near + rise) * (1 - flat) + rolling + hills;
}

let padLevels: number[] | null = null;

/** The land with the farm's and the estate's pads (yard, water hub, weather plot, HQ) graded flat at their mean height. */
function baseHeightAt(x: number, z: number) {
  padLevels ??= pads.map((p) => {
    let sum = 0;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) sum += naturalHeightAt(p.x0 + ((p.x1 - p.x0) * i) / 4, p.z0 + ((p.z1 - p.z0) * j) / 4);
    return sum / 25;
  });
  let h = naturalHeightAt(x, z);
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    // Most samples are outside the pad's blend margin on at least one axis.
    const dx = Math.max(0, p.x0 - x, x - p.x1);
    if (dx >= p.blend) continue;
    const dz = Math.max(0, p.z0 - z, z - p.z1);
    if (dz >= p.blend) continue;
    const d = Math.hypot(dx, dz);
    if (d < p.blend) h += (padLevels[i] - h) * (1 - smooth(0, p.blend, d));
  }
  return h;
}

const riverX = [Math.min(...river.pts.map((p) => p[0])) - river.bank - 20, Math.max(...river.pts.map((p) => p[0])) + river.bank + 20];
let lakeLevel: number | null = null;
/** The lake's water level: a little below the land around it. */
export function lakeWater() {
  return (lakeLevel ??= baseHeightAt(lake.x, lake.z) - 2);
}

/**
 * Ground height at (x, z): the land above, with the river's valley and bed cut into it and
 * the lake's basin scooped out.
 */
export function heightAt(x: number, z: number) {
  let h = baseHeightAt(x, z);
  if (x > riverX[0] && x < riverX[1]) {
    const d = distToLine(x, z, river.pts);
    if (d < river.bed + river.bank) h = riverFloor(z) + (h - riverFloor(z)) * smooth(river.bed, river.bed + river.bank, d);
  }
  const e = lakeDist(x, z);
  if (e < 1.7) {
    const floor = lakeWater() - 1.6;
    h = floor + (h - floor) * smooth(0.82, 1.7, e);
  }
  return h;
}

/**
 * Height of the drawn terrain mesh at (x, z): heightAt sampled on the mesh grid and
 * interpolated across its triangles, so things laid on the ground (the road) sit exactly on it.
 */
export function groundAt(x: number, z: number) {
  const half = world.size / 2, s = world.size / world.segments;
  const u = (x + half) / s, v = (z + half) / s;
  const i = Math.min(world.segments - 1, Math.max(0, Math.floor(u))), j = Math.min(world.segments - 1, Math.max(0, Math.floor(v)));
  const fu = u - i, fv = v - j;
  const ha = gridHeight(i, j), hb = gridHeight(i, j + 1), hd = gridHeight(i + 1, j);
  if (fu + fv <= 1) return ha + (hd - ha) * fu + (hb - ha) * fv;
  const hc = gridHeight(i + 1, j + 1);
  return hc + (hb - hc) * (1 - fu) + (hd - hc) * (1 - fv);
}

// groundAt only ever reads heightAt on the mesh grid's corners, and moving things call it every
// frame, so each corner is worked out once and kept (the same heights, to far below a micrometre)
let grid: Float64Array | null = null;
function gridHeight(i: number, j: number) {
  const n = world.segments + 1;
  grid ??= new Float64Array(n * n).fill(NaN);
  const k = j * n + i;
  let h = grid[k];
  if (h !== h) {
    const half = world.size / 2, s = world.size / world.segments;
    h = grid[k] = heightAt(-half + i * s, -half + j * s);
  }
  return h;
}

/** Where a road crosses the river: carried on a bridge deck this far above the water. */
const DECK = 4.5;

/** Distance from (x, z) to the river's centre line (Infinity well away from it). */
export function riverDist(x: number, z: number) {
  return x > riverX[0] && x < riverX[1] ? distToLine(x, z, river.pts) : Infinity;
}

/** A road's surface height: on the ground, or raised over the river valley on a bridge and embankments. */
export function roadSurfaceAt(x: number, z: number) {
  const g = groundAt(x, z);
  const d = riverDist(x, z);
  if (d === Infinity) return g;
  return Math.max(g, riverWater(z) + DECK - Math.max(0, d - river.waterHalf - 4) * 0.05);
}
