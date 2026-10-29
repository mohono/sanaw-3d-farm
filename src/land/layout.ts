// The hand-drawn land. Three zones stand side by side in the middle of the hero view,
// as on CleverFarm: the apple orchard (left), the glass greenhouse (centre) and the
// wheat farm (right). Coordinates are world metres (x, z); the camera looks toward −z.

import * as THREE from "three";
import { ground } from "./config";
import { farmRoad, fieldA } from "../farm/layout";

export type Pt = [number, number];
export type Plot = { type: number; pts: Pt[]; /** crop-row direction, radians */ rows: number; light: number };

/** The fields stop here; a fenced pasture strip runs across the foreground. */
export const fieldFront = 140;

/** Farm tracks (centre lines). */
export const tracks = {
  /** from the regional road behind the camera, through the foreground gate, up to the greenhouse */
  main: [
    [5, 530],
    [4, 470],
    [3, 260],
    [2, 60],
    [2, -24],
  ] as Pt[],
  /** along the front of the three zones */
  cross: [
    [-252, -22],
    [-91, -22],
    [95, -24],
  ] as Pt[],
  /** between the orchard and the greenhouse, out to the country road */
  west: [
    [-91, -22],
    [-91, -242],
  ] as Pt[],
  /** between the greenhouse and the wheat, out to the country road */
  east: [
    [95, -24],
    [95, -244],
  ] as Pt[],
  /** the farm road between the wheat and the pivot field, from the country road down to the pump station */
  farm: farmRoad,
};
export const trackList: Pt[][] = Object.values(tracks);
export const trackWidth = 4.6;
/** Grass verge each side of a track. */
export const vergeWidth = 3.2;

/**
 * The country road behind the farm: two asphalt lanes across the whole view, between the
 * pasture and the pylons, swinging gently to stay clear of the power line at both ends.
 */
export const road: Pt[] = [
  [-2500, -190],
  [-1600, -205],
  [-1000, -222],
  [-500, -236],
  [-250, -244],
  [250, -247],
  [520, -250],
  [900, -268],
  [1500, -290],
  [2500, -300],
];
export const roadWidth = 7;
/** Gravel shoulder each side of the asphalt. */
export const shoulderWidth = 1.4;

/** The neighbouring farmstead across the fields, beyond the shelter belt (centre and heading). */
export const farmstead = { x: -330, z: -780, rot: 0.12 };
/** The village on the far horizon: its lane and the water tower. */
export const village = {
  lane: [
    [-840, -1225],
    [-720, -1262],
    [-590, -1242],
    [-460, -1280],
  ] as Pt[],
  tower: [-648, -1222] as Pt,
};

export type RoadPoint = { x: number; z: number; /** unit direction of travel */ tx: number; tz: number };
export type RoadPath = { pts: RoadPoint[]; step: number };
const pathCache = new Map<Pt[], RoadPath>();

/** A centre line (road or railway) smoothed into a curve and sampled every 2 m (shared by its mesh, its painted corridor and its traffic). */
export function roadPath(line: Pt[] = road): RoadPath {
  let cached = pathCache.get(line);
  if (cached) return cached;
  const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const n = Math.round(curve.getLength() / 2);
  const pts = curve.getSpacedPoints(n).map((p, i, all) => {
    const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: p.x, z: p.z, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len };
  });
  cached = { pts, step: curve.getLength() / n };
  pathCache.set(line, cached);
  return cached;
}

/** The apple orchard: tree rows run front-to-back every 5 m (at x = multiples of 5). */
export const orchard: Pt[] = [
  [-262, -30],
  [-98, -30],
  [-98, -192],
  [-262, -192],
];

/** The greenhouse lot: gravel apron, the glass house, its service house and water tank. */
export const greenhouseLot: Pt[] = [
  [-82, -30],
  [86, -30],
  [86, -190],
  [-82, -190],
];

export const plots: Plot[] = [
  // left: harvested stubble, the whole foreground left of the meadow and the land left of the orchard
  {
    type: ground.stubble,
    rows: 1.32,
    light: 0.55,
    pts: [
      [-545, 140],
      [-14, 140],
      [-14, -14],
      [-268, -14],
      [-268, -196],
      [-470, -186],
      [-560, 120],
    ],
  },
  // right: the farm's Field A, ripe wheat with its drill rows and tramlines along z (the pivot field and the yard are painted in fieldMap.ts)
  {
    type: ground.wheat,
    rows: 0,
    light: 0.6,
    pts: [
      [fieldA.x0, fieldA.z1],
      [fieldA.x0, fieldA.z0],
      [fieldA.x1, fieldA.z0],
      [fieldA.x1, fieldA.z1],
    ],
  },
  // pasture behind the three zones and the farm, before the tree belt
  {
    type: ground.meadow,
    rows: 0,
    light: 0.5,
    pts: [
      [-470, -186],
      [470, -176],
      [760, -182],
      [760, -300],
      [480, -300],
      [-480, -300],
    ],
  },
  // behind the camera, south of the foreground fence: ploughland, young maize and stubble around the cattle pasture
  { type: ground.ploughed, rows: 0.12, light: 0.78, pts: [[-560, 152], [-247, 152], [-247, 472], [-560, 472]] },
  { type: ground.greenCrop, rows: 1.57, light: 0.55, pts: [[14, 152], [250, 152], [250, 472], [14, 472]] },
  { type: ground.stubble, rows: 0.92, light: 0.62, pts: [[262, 160], [700, 160], [700, 472], [262, 472]] },
  // distant fields on the left (round bales), paler in the haze
  { type: ground.stubble, rows: 0.4, light: 0.75, pts: [[-1200, -120], [-600, -150], [-620, 260], [-1150, 300]] },
  { type: ground.wheat, rows: 1.1, light: 0.4, pts: [[-1250, -700], [-560, -620], [-600, -200], [-1200, -180]] },
];

/** Everything near the camera is drawn by hand; the random patchwork only fills the rest. */
export const authoredBounds = { x: [-620, 540] as [number, number], z: [-320, 480] as [number, number] };
/**
 * The sharp near map covers the authored land plus the farm's eastern fields (to the river).
 * Kept apart from authoredBounds on purpose: widening that would re-deal the random far
 * patchwork and its hedgerows (they draw random numbers only for the cells they keep).
 */
export const nearBounds = { x: [-620, 760] as [number, number], z: authoredBounds.z };

/** Is (x, z) inside the polygon? (even–odd rule) */
export function inPolygon(x: number, z: number, pts: Pt[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from (x, z) to a polyline. */
export function distToLine(x: number, z: number, line: Pt[]) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

/** Distance from (x, z) to the nearest track centre line. */
export const distToTrack = (x: number, z: number) => Math.min(...trackList.map((t) => distToLine(x, z, t)));

/** A polyline shifted sideways by `d` metres (positive = to its left). */
export function offsetLine(line: Pt[], d: number): Pt[] {
  return line.map(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, bz - az);
    return [x + ((bz - az) / len) * d, z - ((bx - ax) / len) * d];
  });
}

/** Distance from (x, z) to the nearest edge of a polygon. */
export function distToEdge(x: number, z: number, pts: Pt[]) {
  return distToLine(x, z, [...pts, pts[0]]);
}
