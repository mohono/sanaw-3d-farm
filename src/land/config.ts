// Everything about the land in one place. Units are metres; +x right, +z toward the viewer, y up.

import { fieldB, pivot, pondCentre } from "../farm/layout";
import { greenhouseLot } from "../greenhouse/layout";
import { lot as orchardLot } from "../orchard/layout";
import { REAL } from "../real/flag";

/** The whole modelled ground; beyond it the photographed horizon takes over. */
export const world = {
  size: 5000,
  segments: 260,
};

/**
 * The photographed sky and horizon (Poly Haven "straw_rolls_field_01", CC0).
 * The panorama is turned so the sun sits just left of the farm, as on CleverFarm.
 */
const photoSky = {
  /** Panorama u (0–1) that appears straight ahead (−z). */
  forwardU: 0.66,
  /** The sharp crop in public/sky/horizon.jpg covers this window of the panorama (u, elevation°). */
  crop: { u0: 0.45, u1: 0.87, e0: -6, e1: 40 },
  /** Sun position in the panorama. */
  sunU: 0.621,
  sunElevation: 9,
  /** Vertical squeeze of the photo above the horizon (its trees were close to its camera). */
  squeeze: 2.6,
  /** Colour the ground fades into toward the horizon (sampled from the photo). */
  haze: "#aaa68f",
};

/**
 * The realistic version's sky (Poly Haven "goegap_road", CC0): a clear evening over arid mountains, which
 * from a drone over the plain stand on the horizon as the Zagros do. Turned so its sun keeps the approved scene's bearing.
 */
const mountainSky = {
  forwardU: 0.639,
  crop: { u0: 0, u1: 1, e0: -3, e1: 24 },
  sunU: 0.6,
  sunElevation: 13,
  squeeze: 1,
  haze: "#aaa68f",
};

export const sky = REAL ? mountainSky : photoSky;

/** Ground types painted into the field map (ids are spaced in the texture, see fieldMap.ts). */
export const ground = {
  meadow: 0,
  wheat: 1,
  ploughed: 2,
  greenCrop: 3,
  track: 4,
  stubble: 5,
  yard: 6,
  rut: 7,
  orchard: 8,
  maize: 9,
  /** compacted gravel, every yard on the estate: the grain yard, the water hub, the greenhouse lot, the orchard yard, the HQ */
  pad: 10,
} as const;

/**
 * The realistic version's opening view: a small drone's 24 mm-style lens (about 46 degrees vertically), flying
 * low enough that nothing reads as a map.
 */
const droneCamera = {
  position: [352, 60, 150] as [number, number, number],
  target: [190, 0, 2] as [number, number, number],
  fov: 46,
  yaw: 0.44,
  pitch: [1.05, 1.38] as [number, number],
  distance: [170, 400] as [number, number],
};

/** Hero camera: a drone high in front of the estate, the whole of it in frame, the back row's buildings toward the top. */
const defaultCamera = REAL ? droneCamera : {
  position: [38, 290, 740] as [number, number, number],
  target: [38, 0, 20] as [number, number, number],
  fov: 40,
  /** How far the visitor may turn the view sideways, radians either side. */
  yaw: 0.44,
  /** Allowed polar angle (from straight up), radians. */
  pitch: [1.05, 1.38] as [number, number],
  distance: [170, 400] as [number, number],
};

/** Show a full growing area with its front yard and the neighbouring lot. */
const focus = typeof location !== "undefined" ? new URLSearchParams(location.search).get("focus") : null;
const focusLot = focus === "greenhouse" ? greenhouseLot : focus === "garden" ? orchardLot : null;
const focusX = focusLot ? (focusLot.x0 + focusLot.x1) / 2 : 0;
const fieldX = (fieldB.x0 + fieldB.x1) / 2;
export const camera = focus === "aquaculture" ? {
  ...defaultCamera,
  position: [pondCentre.x - 54, 138, pondCentre.z + 141] as [number, number, number],
  target: [pondCentre.x - 10, 0, pondCentre.z] as [number, number, number],
  fov: 51,
} : focus === "pivot" ? {
  ...defaultCamera,
  position: [fieldX, 200, pivot.z + 246] as [number, number, number],
  target: [fieldX, 0, pivot.z] as [number, number, number],
  fov: 53,
} : focusLot ? {
  ...defaultCamera,
  position: [focusX + (focus === "garden" ? -154 : 154), 208, 211] as [number, number, number],
  target: [focusX, 0, 9] as [number, number, number],
  fov: 49,
} : defaultCamera;

export const light = {
  sunColor: REAL ? "#ffe4c2" : "#ffdcae",
  sunIntensity: REAL ? 3.6 : 3.2,
  fogDensity: 0.00042,
};

/** The farmyard area (grass blades are limited to around it). */
export const farm = {
  halfWidth: 170,
  halfDepth: 120,
};

export const grass = {
  /** Blades per square metre. */
  density: 10,
  height: [0.3, 0.65] as [number, number],
  base: "#6a7f30",
  tip: "#c7d47c",
};
