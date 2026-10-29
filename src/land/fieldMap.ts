import * as THREE from "three";
import { ground, world } from "./config";
import { authoredBounds, greenhouseLot, offsetLine, orchard, plots, trackList, trackWidth, vergeWidth, type Pt } from "./layout";

// The land painted into one data texture the ground shader reads:
//   R = ground type × STEP, G = crop-row direction (0–1 → 0–π), B = per-field brightness.
// Anti-aliased edge pixels fall between type ids and read as meadow: a natural grass margin.

export const STEP = 30;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rect = { x0: number; z0: number; w: number; d: number };

/** Paint the land into a canvas covering `rect` (world metres) at `size` pixels across. */
function paint(rect: Rect, width: number, withPatchwork: boolean) {
  const height = Math.round((width * rect.d) / rect.w);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d")!;
  const r = rng(11);
  const sx = width / rect.w;
  const X = (x: number) => (x - rect.x0) * sx;
  const Z = (z: number) => (z - rect.z0) * sx;
  const rgb = (type: number, dir: number, light: number) => `rgb(${type * STEP},${Math.round((dir / Math.PI) * 255) & 255},${Math.round(light * 255)})`;
  const poly = (pts: Pt[]) => {
    g.beginPath();
    pts.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.closePath();
  };

  g.fillStyle = rgb(ground.meadow, 0, 0.5);
  g.fillRect(0, 0, width, height);

  if (withPatchwork) {
    // far patchwork: jittered grid of fields, kept out of the hand-drawn area
    const cell = 170;
    const half = world.size / 2;
    const weights: [number, number][] = [
      [ground.wheat, 0.36],
      [ground.stubble, 0.24],
      [ground.ploughed, 0.18],
      [ground.greenCrop, 0.14],
      [ground.meadow, 0.08],
    ];
    const pick = () => {
      let x = r();
      for (const [t, w] of weights) if ((x -= w) <= 0) return t;
      return ground.wheat;
    };
    const jit = new Map<string, Pt>();
    const corner = (i: number, j: number): Pt => {
      const k = `${i},${j}`;
      if (!jit.has(k)) jit.set(k, [i * cell - half + (r() - 0.5) * cell * 0.55, j * cell - half + (r() - 0.5) * cell * 0.55]);
      return jit.get(k)!;
    };
    const n = Math.ceil(world.size / cell);
    const [bx0, bx1] = authoredBounds.x, [bz0, bz1] = authoredBounds.z;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
        const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2;
        if (cx > bx0 - cell && cx < bx1 + cell && cz > bz0 - cell && cz < bz1 + cell) continue;
        g.fillStyle = rgb(pick(), r() * Math.PI, 0.35 + r() * 0.35);
        poly(q.map(([x, z]) => [cx + (x - cx) * 0.95, cz + (z - cz) * 0.95] as Pt));
        g.fill();
      }
  }

  // the hand-drawn fields
  for (const p of plots) {
    g.fillStyle = rgb(p.type, p.rows, p.light);
    poly(p.pts);
    g.fill();
  }

  // the three zones' own ground
  g.fillStyle = rgb(ground.orchard, 0, 0.5);
  poly(orchard);
  g.fill();
  g.fillStyle = rgb(ground.yard, 0, 0.5);
  poly(greenhouseLot);
  g.fill();

  // tracks: all verges first, then the dirt, ruts and grassy middles on top (so junctions merge)
  const line = (w: number, style: string, pts: Pt[]) => {
    g.strokeStyle = style;
    g.lineWidth = w * sx;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    pts.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  };
  for (const t of trackList) line(trackWidth + vergeWidth * 2, rgb(ground.meadow, 0, 0.62), t);
  for (const t of trackList) line(trackWidth, rgb(ground.track, 0, 0.5), t);
  for (const t of trackList) {
    line(1.0, rgb(ground.rut, 0, 0.5), offsetLine(t, 1.0));
    line(1.0, rgb(ground.rut, 0, 0.5), offsetLine(t, -1.0));
  }
  for (const t of trackList) line(0.9, rgb(ground.meadow, 0, 0.55), t);

  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** The hand-drawn area, painted sharply (about 0.35 m per pixel). */
export const nearRect: Rect = {
  x0: authoredBounds.x[0],
  z0: authoredBounds.z[0],
  w: authoredBounds.x[1] - authoredBounds.x[0],
  d: authoredBounds.z[1] - authoredBounds.z[0],
};

let maps: { far: THREE.Texture; near: THREE.Texture } | null = null;

/** The two field maps (painted once, shared by the ground and the close-up detail patches). */
export function fieldMaps() {
  const half = world.size / 2;
  maps ??= {
    far: paint({ x0: -half, z0: -half, w: world.size, d: world.size }, 4096, true),
    near: paint(nearRect, Math.round(nearRect.w / 0.35), false),
  };
  return maps;
}
