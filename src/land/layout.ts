// The hand-drawn land. Three zones stand side by side in the middle of the hero view,
// as on CleverFarm: the apple orchard (left), the glass greenhouse (centre) and the
// wheat farm (right). Coordinates are world metres (x, z); the camera looks toward −z.

import { ground } from "./config";

export type Pt = [number, number];
export type Plot = { type: number; pts: Pt[]; /** crop-row direction, radians */ rows: number; light: number };

/** The fields stop here; a fenced pasture strip runs across the foreground. */
export const fieldFront = 140;

/** Farm tracks (centre lines). */
export const tracks = {
  /** from the road behind the camera, through the foreground gate, up to the greenhouse */
  main: [
    [4, 470],
    [3, 260],
    [2, 60],
    [2, -24],
  ] as Pt[],
  /** along the front of the three zones */
  cross: [
    [-232, -22],
    [-55, -22],
    [66, -24],
  ] as Pt[],
  /** between the orchard and the greenhouse */
  west: [
    [-55, -22],
    [-55, -196],
  ] as Pt[],
  /** between the greenhouse and the wheat */
  east: [
    [66, -24],
    [66, -198],
  ] as Pt[],
};
export const trackList: Pt[][] = Object.values(tracks);
export const trackWidth = 4.6;
/** Grass verge each side of a track. */
export const vergeWidth = 3.2;

/** The apple orchard: tree rows run front-to-back every 5 m (at x = multiples of 5). */
export const orchard: Pt[] = [
  [-242, -30],
  [-62, -30],
  [-62, -192],
  [-242, -192],
];

/** The greenhouse lot: gravel apron, the glass house, its service house and water tank. */
export const greenhouseLot: Pt[] = [
  [-46, -30],
  [58, -30],
  [58, -150],
  [-46, -150],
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
      [-248, -14],
      [-248, -196],
      [-470, -186],
      [-560, 120],
    ],
  },
  // right: the farm, standing wheat from the foreground back to the pasture, rising gently
  {
    type: ground.wheat,
    rows: 1.95,
    light: 0.6,
    pts: [
      [74, 140],
      [74, -200],
      [300, -200],
      [470, -176],
      [520, 160],
      [520, 140],
    ],
  },
  // pasture behind the three zones, before the tree belt
  {
    type: ground.meadow,
    rows: 0,
    light: 0.5,
    pts: [
      [-470, -186],
      [470, -176],
      [480, -300],
      [-480, -300],
    ],
  },
  // distant fields on the left (round bales), paler in the haze
  { type: ground.stubble, rows: 0.4, light: 0.75, pts: [[-1200, -120], [-600, -150], [-620, 260], [-1150, 300]] },
  { type: ground.wheat, rows: 1.1, light: 0.4, pts: [[-1250, -700], [-560, -620], [-600, -200], [-1200, -180]] },
];

/** Everything near the camera is drawn by hand; the random patchwork only fills the rest. */
export const authoredBounds = { x: [-620, 540] as [number, number], z: [-320, 480] as [number, number] };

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
