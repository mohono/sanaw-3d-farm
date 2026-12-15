import { expansion, apiary, dairy, poultry, yards, beds, grazing, sheepField, sheepShelter } from "../animal/layout";
import * as THREE from "three";
import { ground, world } from "./config";
import { elevator, lake, railway, river, road2, siding, woodland } from "./world";
import { feedYard, maizeRadius, pivot, pumpPad, reservoirPad, weatherPaths, weatherPlot, yard } from "../farm/layout";
import { grassStrips, lot as orchard, yard as orchardYard } from "../orchard/layout";
import { hq, solar } from "../estate/layout";
import { greenhouseLot, shell } from "../greenhouse/layout";
import { authoredBounds, drives, fieldBOutline, nearBounds, road, farmstead, offsetLine, plots, village, roadPath, roadWidth, shoulderWidth, trackList, trackWidth, vergeWidth, type Pt } from "./layout";

// The land painted into one data texture the ground shader reads:
//   R = ground type × STEP, G = crop-row direction (0–1 → 0–π), B = per-field brightness.
// Anti-aliased edge pixels fall between type ids and read as meadow: a natural grass margin.

export const STEP = 25;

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

export type Field = { pts: Pt[]; type: number; dir: number; light: number };
let fieldsCache: Field[] | null = null;

/** The far patchwork: a jittered grid of fields with gaps for margins, kept out of the hand-drawn area. */
export function patchworkFields() {
  if (fieldsCache) return fieldsCache;
  const r = rng(11);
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
  const out: Field[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2;
      if (cx > bx0 - cell && cx < bx1 + cell && cz > bz0 - cell && cz < bz1 + cell) continue;
      out.push({ type: pick(), dir: r() * Math.PI, light: 0.35 + r() * 0.35, pts: q.map(([x, z]) => [cx + (x - cx) * 0.95, cz + (z - cz) * 0.95] as Pt) });
    }
  return (fieldsCache = out);
}

/** Paint the land into a canvas covering `rect` (world metres) at `size` pixels across. */
function paint(rect: Rect, width: number, withPatchwork: boolean) {
  const height = Math.round((width * rect.d) / rect.w);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d")!;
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

  if (withPatchwork)
    for (const f of patchworkFields()) {
      g.fillStyle = rgb(f.type, f.dir, f.light);
      poly(f.pts);
      g.fill();
    }

  // the hand-drawn fields
  for (const p of plots) {
    g.fillStyle = rgb(p.type, p.rows, p.light);
    poly(p.pts);
    g.fill();
  }

  // the wider world: river meadows, the lake's shore, the woodland floor, the railway's strip
  {
    const stroke = (pts: Pt[], w: number, style: string) => {
      g.strokeStyle = style;
      g.lineWidth = w * sx;
      g.lineJoin = g.lineCap = "round";
      g.beginPath();
      pts.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.stroke();
    };
    stroke(river.pts, (river.bed + river.bank) * 2 + 30, rgb(ground.meadow, 0, 0.66));
    stroke(river.pts, (river.bed + 14) * 2, rgb(ground.meadow, 0, 0.42));
    const ring = (k: number): Pt[] =>
      Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2, u = Math.cos(a) * lake.rx * k, v = Math.sin(a) * lake.rz * k;
        const c = Math.cos(lake.rot), sn = Math.sin(lake.rot);
        return [lake.x + u * c + v * sn, lake.z - u * sn + v * c] as Pt;
      });
    g.fillStyle = rgb(ground.meadow, 0, 0.62);
    poly(ring(1.9));
    g.fill();
    g.fillStyle = rgb(ground.meadow, 0, 0.4);
    poly(ring(1.25));
    g.fill();
    g.fillStyle = rgb(ground.meadow, 0, 0.3);
    poly(woodland);
    g.fill();
    stroke(railway, 26, rgb(ground.meadow, 0, 0.6));
    stroke(siding, 18, rgb(ground.meadow, 0, 0.6));
    g.fillStyle = rgb(ground.yard, 0, 0.48);
    poly([[elevator.x - 32, elevator.z - 70], [elevator.x + 40, elevator.z - 70], [elevator.x + 40, elevator.z + 60], [elevator.x - 32, elevator.z + 60]]);
    g.fill();
  }

  // the neighbours: the farmstead's yard, the village's gardens and lane
  {
    const { x, z, rot } = farmstead;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const rect = (x0: number, z0: number, x1: number, z1: number): Pt[] =>
      ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as Pt[]).map(([dx, dz]) => [x + dx * c + dz * sn, z - dx * sn + dz * c]);
    g.fillStyle = rgb(ground.meadow, 0, 0.62);
    poly(rect(-80, -40, 80, 60));
    g.fill();
    g.fillStyle = rgb(ground.yard, 0, 0.45);
    poly(rect(-60, -24, 58, 44));
    g.fill();
    g.strokeStyle = rgb(ground.meadow, 0, 0.6);
    g.lineWidth = 60 * sx;
    g.lineJoin = g.lineCap = "round";
    g.beginPath();
    village.lane.forEach(([lx, lz], k) => (k ? g.lineTo(X(lx), Z(lz)) : g.moveTo(X(lx), Z(lz))));
    g.stroke();
    g.strokeStyle = rgb(ground.track, 0, 0.5);
    g.lineWidth = 5 * sx;
    g.stroke();
  }

  // the country road's corridor: mown verges (the road and its shoulders are their own mesh)
  {
    const corridor = (w: number, style: string) => {
      g.strokeStyle = style;
      g.lineWidth = w * sx;
      g.lineJoin = "round";
      for (const line of [road, road2]) {
        g.beginPath();
        roadPath(line).pts.forEach(({ x, z }, k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
        g.stroke();
      }
    };
    corridor(roadWidth + shoulderWidth * 2 + 10, rgb(ground.meadow, 0, 0.66));
  }

  // the orchard's and the greenhouse's own ground
  g.fillStyle = rgb(ground.orchard, 0, 0.5);
  g.fillRect(X(orchard.x0), Z(orchard.z0), (orchard.x1 - orchard.x0) * sx, (orchard.z1 - orchard.z0) * sx);
  // the orchard's headlands and alleys are plain mown grass (only the planted blocks get the row strips), its service yard gravel
  g.fillStyle = rgb(ground.meadow, 0, 0.56);
  for (const r of grassStrips) g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sx);
  // every yard on the estate is the same compacted gravel
  g.fillStyle = rgb(ground.pad, 0, 0.5);
  g.fillRect(X(orchardYard.x0), Z(orchardYard.z0), (orchardYard.x1 - orchardYard.x0) * sx, (orchardYard.z1 - orchardYard.z0) * sx);
  // End the gravel just beyond the rear fans. Leave a grass buffer along the fence.
  const backStrip = shell.z0 - 4.5;
  g.fillRect(X(greenhouseLot.x0), Z(backStrip), (greenhouseLot.x1 - greenhouseLot.x0) * sx, (greenhouseLot.z1 - backStrip) * sx);

  // the farm: Field B's dry corners (last year's stubble), the pivot's maize circle inside them, and the graded pads
  {
    const rect = (r: { x0: number; z0: number; x1: number; z1: number }): Pt[] => [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
    g.fillStyle = rgb(ground.stubble, Math.PI / 2, 0.66);
    poly(fieldBOutline);
    g.fill();
    g.fillStyle = rgb(ground.maize, 0, 0.55);
    g.beginPath();
    g.arc(X(pivot.x), Z(pivot.z), maizeRadius * sx, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rgb(ground.meadow, 0, 0.56);
    poly(rect(reservoirPad));
    g.fill();
    g.fillStyle = rgb(ground.pad, 0, 0.5);
    // the water hub's gravel only under the well and the booster (the reservoir's berms are grassed)
    for (const r of [yard, pumpPad, feedYard]) {
      poly(rect(r));
      g.fill();
    }
  }

  if (expansion) {
    for (const r of [grazing, sheepField, sheepShelter, apiary, poultry, dairy, ...yards, ...beds]) {
      const surface = r === sheepShelter || yards.includes(r) ? ground.pad : ground.meadow;
      const light = r === grazing ? 0.78 : r === sheepField ? 0.66 : 0.58;
      g.fillStyle = rgb(surface, 0, light);
      g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sx);
    }
  }

  // the HQ corner: the garden's mown lawn, grass kept short under the solar panels, and gravel round
  // the gatehouse, the office and the car park, the same as every yard on the estate
  {
    const fill = (r: { x0: number; x1: number; z0: number; z1: number }, style: string) => {
      g.fillStyle = style;
      g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sx);
    };
    fill(hq.garden, rgb(ground.meadow, 0, 0.68));
    fill(solar, rgb(ground.meadow, 0, 0.44));
    // where the office and its car park stood, mown lawn now, part of the house's grounds
    fill({ x0: 106, x1: 158, z0: 256, z1: 304 }, rgb(ground.meadow, 0, 0.62));
    // the office and its car park at the crossroads, and the gatehouse at the main gate
    fill({ x0: 100.6, x1: hq.parking.x1 + 3, z0: hq.office.z0 - 3, z1: hq.parking.z1 + 3 }, rgb(ground.pad, 0, 0.5));
    fill({ x0: 100.6, x1: hq.gatehouse.x1 + 6, z0: hq.gatehouse.z0 - 5, z1: hq.gatehouse.z1 + 5 }, rgb(ground.pad, 0, 0.5));
    // the weather station: its mown lawn, bright against the dry grass round it, and its gravel paths
    const w = weatherPlot, h = w.size / 2;
    fill({ x0: w.x - h, x1: w.x + h, z0: w.z - h, z1: w.z + h }, rgb(ground.greenCrop, 0, 0.9));
    g.strokeStyle = rgb(ground.pad, 0, 0.5);
    g.lineWidth = 1.1 * sx;
    g.lineCap = "round";
    for (const path of weatherPaths) {
      g.beginPath();
      path.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.stroke();
    }
  }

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
  for (const drive of drives) line(trackWidth, rgb(ground.pad, 0, 0.5), drive);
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

/** The hand-drawn area and the farm's eastern fields, painted sharply (about 0.35 m per pixel). */
export const nearRect: Rect = {
  x0: nearBounds.x[0],
  z0: nearBounds.z[0],
  w: nearBounds.x[1] - nearBounds.x[0],
  d: nearBounds.z[1] - nearBounds.z[0],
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
