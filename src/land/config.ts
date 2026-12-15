import { expansion, apiary, poultry, grazing, dairy, sheepField } from "../animal/layout";
import { estate } from "../estate/layout";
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
function view(position: [number, number, number], target: [number, number, number], fov = 52) {
  return { ...defaultCamera, position, target, fov };
}
const midX = (estate.x0 + estate.x1) / 2;
export const apiaryFocus = expansion && focus === "beekeeping";
// Looking along the long axis in portrait keeps the farm out of the distant haze.
// Frame the two closest fence corners with room for the idle camera drift.
export function overview(aspect: number) {
  const midZ = (estate.z0 + estate.z1) / 2;
  const portrait = aspect < 1;
  const fov = portrait ? 65 : 49;
  const pitch = (portrait ? 67 : 54) * Math.PI / 180;
  const x = midX + (portrait ? 65 : 0), z = midZ + (portrait ? 0 : 49);
  const width = portrait ? estate.z1 - estate.z0 : estate.x1 - estate.x0;
  const near = (portrait ? estate.x1 - x : estate.z1 - z) * Math.cos(pitch);
  const fit = near + width * 0.54 / (aspect * Math.tan(fov * Math.PI / 360));
  const distance = Math.max(portrait ? 790 : 730, fit);
  const back = distance * Math.cos(pitch);
  return view([x + (portrait ? back : 0), distance * Math.sin(pitch), z + (portrait ? 0 : back)], [x, 0, z], fov);
}

export function expandedView(aspect: number) {
  if (!expansion) return;
  if (!focus || focus === "overview") return overview(aspect);
  switch (focus) {
    case "beekeeping": {
      const x = (apiary.x0 + apiary.x1) / 2, z = (apiary.z0 + apiary.z1) / 2, y = 4;
      // Look down the rows on phones so all three banks stay in frame.
      if (aspect < 1) {
        const d = Math.max(58, 12 + 30 / aspect);
        return view([x + 6 + d * 0.45, y + d * 0.89, z], [x + 6, y, z], 60);
      }
      const scale = Math.max(1, 1.5 / aspect);
      return view([x + 17 * scale, y + 31 * scale, z + 3 + 43 * scale], [x, y, z + 3], 51);
    }
    case "poultry": {
      // Keep all three open bays in the middle of narrow screens.
      const offset = Math.max(0, Math.min(1, (aspect - 1) * 3));
      const x = (poultry.x0 + poultry.x1) / 2;
      return view([x + 28 * offset, 116 - 11 * offset, 14 + 31 * offset], [x, 5, -71 + 5 * offset], 49);
    }
    case "sheep": {
      const x = (sheepField.x0 + sheepField.x1) / 2;
      const d = aspect < 1 ? Math.max(97, 17 + 50 / aspect) : 88;
      return view([x + (aspect < 1 ? 0 : 11), d * 0.74, 163 + d * 0.67], [x, 0, 163], 54);
    }
    case "cattle": return view([475, 76, 254], [468, 0, 155], 55);
    case "livestock": {
      const x = (sheepField.x0 + dairy.x1) / 2, z = (grazing.z0 + dairy.z1) / 2;
      if (aspect < 1) {
        const d = Math.max(205, 45 + 141 / aspect);
        return view([x, d * 0.9, z + 18 + d * 0.435], [x, 0, z + 18], 62);
      }
      return view([dairy.x1 + 12, 151, 357], [x, 0, z + 24], 51);
    }
  }
}
export const camera = expandedView(16 / 9) ?? (focus === "aquaculture" ? {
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
} : defaultCamera);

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
