// One wind for everything: the ground shader brightens and darkens the wheat as gusts
// roll across it, and the 3D stalks bend with exactly the same waves.

export const wind = {
  uniforms: { uTime: { value: 0 } },
};

/** GLSL: gust strength (−1…1) at world position `p` (x, z) and time `t`. */
export const windGLSL = /* glsl */ `
float gustAt(vec2 p, float t) {
  float a = sin(dot(p, vec2(0.80, 0.60)) * 0.045 - t * 0.95);
  float b = sin(dot(p, vec2(-0.35, 0.94)) * 0.021 - t * 0.52 + 1.7);
  float c = sin(dot(p, vec2(0.6, -0.8)) * 0.11 - t * 1.7);
  return a * 0.55 + a * b * 0.35 + c * 0.1;
}`;

/** The same gust on the CPU (for things that move with the wind outside a shader: the weather station's cups and vane). */
export function gustAt(x: number, z: number, t: number) {
  const a = Math.sin((x * 0.8 + z * 0.6) * 0.045 - t * 0.95);
  const b = Math.sin((x * -0.35 + z * 0.94) * 0.021 - t * 0.52 + 1.7);
  const c = Math.sin((x * 0.6 - z * 0.8) * 0.11 - t * 1.7);
  return a * 0.55 + a * b * 0.35 + c * 0.1;
}
/** Where the wind blows toward (unit, in x and z): the gusts roll across the land this way. */
export const WIND_DIR = [0.8, 0.6] as const;
