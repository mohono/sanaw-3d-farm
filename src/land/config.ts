// Everything about the land in one place. Units are metres; +x right, +z toward the viewer, y up.

/** The whole modelled ground; beyond it the photographed horizon takes over. */
export const world = {
  size: 5000,
  segments: 260,
};

/**
 * The photographed sky and horizon (Poly Haven "straw_rolls_field_01", CC0).
 * The panorama is turned so the sun sits just left of the farm, as on CleverFarm.
 */
export const sky = {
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

/** Hero camera: a drone high in front of the estate, the whole of it in frame, the back row's buildings toward the top. */
export const camera = {
  position: [38, 290, 740] as [number, number, number],
  target: [38, 0, 20] as [number, number, number],
  fov: 40,
  /** How far the visitor may turn the view sideways, radians either side. */
  yaw: 0.44,
  /** Allowed polar angle (from straight up), radians. */
  pitch: [1.05, 1.38] as [number, number],
  distance: [170, 400] as [number, number],
};

export const light = {
  sunColor: "#ffdcae",
  sunIntensity: 3.2,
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
