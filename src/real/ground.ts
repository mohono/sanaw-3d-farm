// The realistic version's touch on the ground's colour: a Kermanshah July has burned most of the
// unirrigated grass to straw. Patches at several scales break the even lawn green, using the
// ground's own scanned textures sampled far too coarsely to repeat. Runs inside the ground's
// shader, after each surface has its colour and before the far-field marks are applied.

export const realGroundGLSL = /* glsl */ `
if (type < 0.5) {
  float p1 = texture2D(uStraw, wxz * 0.0137).r / 0.426;
  float p2 = texture2D(uGrass, wxz.yx * 0.0531 + 0.31).g / 0.236;
  float p3 = texture2D(uStraw, wxz * 0.211 + 0.67).g / 0.304;
  float dry = smoothstep(0.82, 1.22, p1 * 0.6 + p2 * 0.4);
  vec3 burnt = vec3(0.47, 0.39, 0.215) * (0.8 + 0.3 * p3);
  col = mix(col * vec3(1.12, 1.0, 0.82) * (0.72 + 0.34 * p2), burnt, 0.32 + 0.55 * dry);
  col *= 0.9 + 0.14 * p3;
}`;
