import { expansion, drives as animalDrives } from "../animal/layout";
// The hand-drawn land. The four zones make one estate (see src/estate/layout.ts): the orchard and
// the greenhouse complex, with the maize pivot in front of them; the
// wheat with its grain yard and the HQ corner beside them. Around it, the neighbours' fields. Coordinates are world
// metres (x, z); the camera looks toward −z.

import * as THREE from "three";
import { ground } from "./config";
import { dock, farmRoad, fieldA, fieldB, pondCentre, pumpPad, waterSideZ0 } from "../farm/layout";
import { estate, mainRoadX, orchardRoadZ, pivotRoadZ, ring, solar } from "../estate/layout";
import { fenceLine } from "../greenhouse/layout";
import { yard as orchardYard } from "../orchard/layout";

export type Pt = [number, number];
export type Plot = { type: number; pts: Pt[]; /** crop-row direction, radians */ rows: number; light: number };

/** The neighbours' land begins this far outside the estate's fence (a grass margin between). */
const M = 8;

/** The estate's tracks (centre lines). */
export const tracks = {
  /** the main road: from the regional road behind the camera, through the main gate, to the back of the estate */
  main: [
    [mainRoadX, 532],
    [mainRoadX, estate.z1],
    [mainRoadX, ring.z0],
  ] as Pt[],
  /** Short drives to the shared yards leave the planted blocks uninterrupted. */
  greenhouse: [
    [mainRoadX, fenceLine.gateZ],
    [fenceLine.x1, fenceLine.gateZ],
  ] as Pt[],
  orchard: [
    [-91, orchardYard.z0 + 4],
    [orchardYard.x1, orchardYard.z0 + 4],
  ] as Pt[],
  /** between the orchard and greenhouse complex and the pivot field */
  pivotRoad: [
    [ring.x0, orchardRoadZ],
    [-135, orchardRoadZ],
    [-91, pivotRoadZ],
    [mainRoadX, pivotRoadZ],
  ] as Pt[],
  /** between the orchard and the greenhouse, from the pivot road to the back of the estate */
  west: [
    [-91, pivotRoadZ],
    [-91, ring.z0],
  ] as Pt[],
  /** In the original layout the farm road closes the loop. */
  ring: [
    [ring.x1, ring.z1],
    [ring.x0, ring.z1],
    [ring.x0, ring.z0],
    [ring.x1, ring.z0],
    ...(expansion ? [[ring.x1, ring.z1] as Pt] : []),
  ] as Pt[],
  /** the farm road beside the grain yard, from the lorry gate on the country road to the front */
  farm: farmRoad,
  /** from the pivot road to the west edge of the pump station */
  hub: [
    [pumpPad.x0 - 5, pivotRoadZ],
    [pumpPad.x0 - 5, pondCentre.z],
    [pumpPad.x0, pondCentre.z],
  ] as Pt[],
  feed: [[pumpPad.x0 - 5, dock.z], [pumpPad.x0, dock.z]] as Pt[],
  /** from the main road to the solar plant's gate */
  solar: [
    [mainRoadX, solar.gateZ],
    [solar.x0, solar.gateZ],
  ] as Pt[],
};
/** The dry ground follows the bend where the two sides of the cross road meet. */
export const fieldBOutline: Pt[] = [
  [fieldB.x0, fieldB.z0], [tracks.pivotRoad[1][0], fieldB.z0],
  [tracks.pivotRoad[2][0], waterSideZ0], [fieldB.x1, waterSideZ0],
  [fieldB.x1, fieldB.z1], [fieldB.x0, fieldB.z1],
];
/** Gravel drives meet the service yards without a grass verge. */
export const drives = [tracks.greenhouse, tracks.orchard, tracks.feed, ...(expansion ? animalDrives : [])];
export const trackList: Pt[][] = Object.values(tracks).filter((line) => !drives.includes(line));
const allTracks = [...trackList, ...drives];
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

export const plots: Plot[] = [
  // west of the estate: harvested stubble on the neighbour's land
  {
    type: ground.stubble,
    rows: 1.32,
    light: 0.55,
    pts: [
      [-545, estate.z1 + 22],
      [estate.x0 - M, estate.z1 + 22],
      [estate.x0 - M, estate.z0 - M],
      [-470, estate.z0 - M + 10],
      [-560, 120],
    ],
  },
  // the estate's Field A, ripe wheat with its drill rows and tramlines along z (Field B, the yard and the pads are painted in fieldMap.ts)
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
  // pasture behind the estate, between its fence and the country road, out to the river
  {
    type: ground.meadow,
    rows: 0,
    light: 0.5,
    pts: [
      [-470, estate.z0 - M + 10],
      [estate.x1 + M, estate.z0 - M],
      [expansion ? 607 : 470, -190],
      [760, -190],
      [760, -300],
      [480, -300],
      [-480, -300],
    ],
  },
  // in front of the estate, behind the camera: ploughland, young maize either side of the access lane, and stubble
  { type: ground.ploughed, rows: 0.12, light: 0.78, pts: [[-560, estate.z1 + 22], [-247, estate.z1 + 22], [-247, 472], [-560, 472]] },
  { type: ground.greenCrop, rows: 1.57, light: 0.55, pts: [[expansion ? -235 : 0, estate.z1 + 16], [mainRoadX - 9, estate.z1 + 16], [mainRoadX - 9, 472], [expansion ? -235 : 0, 472]] },
  { type: ground.stubble, rows: 0.92, light: 0.62, pts: [[mainRoadX + 9, estate.z1 + 16], [700, estate.z1 + 16], [700, 472], [mainRoadX + 9, 472]] },
  // distant fields on the left (round bales), paler in the haze
  { type: ground.stubble, rows: 0.4, light: 0.75, pts: [[-1200, -120], [-600, -150], [-620, 260], [-1150, 300]] },
  { type: ground.wheat, rows: 1.1, light: 0.4, pts: [[-1250, -700], [-560, -620], [-600, -200], [-1200, -180]] },
  // east of the estate, where the pivot used to stand, the neighbours' fields down to the river meadows: young
  // crop, stubble and fresh ploughland, so the estate's straight edges stand against a patchwork
  ...(expansion ? [] : [{ type: ground.greenCrop, rows: 0.3, light: 0.5, pts: [[estate.x1 + M + 6, -180], [560, -180], [548, 40], [estate.x1 + M + 6, 46]] } as Plot]),
  { type: ground.stubble, rows: 1.62, light: 0.58, pts: [[572, -180], [735, -180], [735, 34], [expansion ? 572 : 560, 40]] },
  { type: ground.ploughed, rows: 1.45, light: 0.85, pts: [[estate.x1 + M + 6, 58], [735, 46], [735, estate.z1 + 10], [estate.x1 + M + 6, estate.z1 + 10]] },
  // west of the estate, the far end of the neighbour's stubble ploughed in already
  { type: ground.ploughed, rows: 0.2, light: 0.8, pts: [[-545, 120], [estate.x0 - M, 128], [estate.x0 - M, estate.z1 + 22], [-545, estate.z1 + 22]] },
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
  let bestSquared = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const ex = x - (ax + dx * t), ez = z - (az + dz * t);
    bestSquared = Math.min(bestSquared, ex * ex + ez * ez);
  }
  return Math.sqrt(bestSquared);
}

/** Distance from (x, z) to the nearest track centre line. */
export const distToTrack = (x: number, z: number) => Math.min(...allTracks.map((t) => distToLine(x, z, t)));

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
