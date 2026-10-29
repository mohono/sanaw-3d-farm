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
 * Ground height at (x, z): the three zones in the middle are graded flat, the wheat on
 * the right swells gently toward the back, and the land beyond rolls softly into the haze.
 */
export function heightAt(x: number, z: number) {
  // gentle swells everywhere near the farm
  const near = (fbm(x / 260 + 3, z / 260 + 9) - 0.5) * 5;
  // the wheat (right of the zones) rises gently toward the back
  const rise = smooth(70, 220, x) * smooth(260, -150, z) * 7;
  // the three zones and the meadow in front of them are graded flat
  const zx = Math.max(0, Math.max(-250 - x, x - 72)), zz = Math.max(0, Math.max(-200 - z, z - 150));
  const flat = 1 - smooth(0, 60, Math.hypot(zx, zz));
  // farther away: wider rolling land, then low hills
  const d = Math.hypot(x, z + 100);
  const rolling = smooth(500, 1200, d) * (fbm(x / 700, z / 700) - 0.45) * 22;
  // kept low so they stay under the photographed horizon line
  const hills = smooth(1400, 2400, d) * fbm(x / 1100 + 7, z / 1100 + 3) * 24;
  return (near + rise) * (1 - flat) + rolling + hills;
}
