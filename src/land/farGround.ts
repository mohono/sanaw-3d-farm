// What the ground shows from far away. Up close the scanned textures carry the detail, but they
// repeat every few metres, and from the air that repeat reads as woven cloth. So as a pixel comes
// to cover more ground they fade to their average colour (see DTEX in Landscape), and the marks a
// real field shows from the air take over. These come from the same textures, sampled so coarsely
// that they never visibly repeat, and the GPU's mipmaps keep them from shimmering.

/** The textures' average colour (linear), measured from public/tex, to read their variation about. */
const AVG = { strawR: 0.426, strawG: 0.304, grassG: 0.236, soilG: 0.0515 };

/** Goes after the shader's uniforms. Everything returned is relative: 0 is average. */
export const farGroundGLSL = /* glsl */ `
// metres of ground under one screen pixel: the root of its area, so it doesn't change as the view turns
float pixelMetres(vec2 p) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  return sqrt(abs(dx.x * dy.y - dx.y * dy.x));
}
// the long streaks that drills, sprayers and combines leave down a field: metres across, far longer along
float farStreak(float across, float along) {
  float a = texture2D(uStraw, vec2(along * 0.0013, across * 0.027)).r / ${AVG.strawR} - 1.0;
  float b = texture2D(uSoil, vec2(along * 0.0029 + 0.37, across * 0.071)).g / ${AVG.soilG} - 1.0;
  return a * 0.6 + b * 0.4;
}
// patches of different soil and moisture, turned off the world grid. x: broad and soft, read from a
// blurrier mip, for bare soil. y: the same with finer edges, tens of metres across, for anything growing
vec2 farPatch(vec2 p) {
  vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
  float a = texture2D(uStraw, q * 0.0011, 3.0).g / ${AVG.strawG} - 1.0;
  float b = texture2D(uGrass, q.yx * 0.0037 + 0.21).g / ${AVG.grassG} - 1.0;
  return vec2(a, a * 0.6 + b * 0.65);
}`;

/** Goes after the surface colour is chosen: needs col, type, weave, farS and farP. */
export const farMarksGLSL = /* glsl */ `
        if (weave > 0.001) {
          float drier = smoothstep(0.02, 0.35, farP.y) * weave;
          float damper = smoothstep(0.02, 0.35, -farP.y) * weave;
          if (type < 0.5) {
            // meadow: yellower where it is drying out, darker where it stays damp
            col = mix(col, col * vec3(1.22, 1.06, 0.62), drier * 0.75);
            col *= 1.0 - damper * 0.2;
            col *= 1.0 + farS * 0.12 * weave;
          } else if (type < 1.5) {
            // wheat, its stubble and the earth turned under it
            col *= 1.0 + (farS * 0.3 + farP.y * 0.16) * weave;
          } else if (type < 2.5) {
            // ploughed: the furrow lines still show as streaks, and the soil dries paler across broad soft areas, the same brown
            col = mix(col, col * vec3(1.42, 1.36, 1.28), smoothstep(-0.08, 0.2, farP.x) * weave);
            col *= 1.0 + farS * 0.6 * weave;
          } else if (type < 3.5) {
            // green crop: thinner and yellower in patches
            col = mix(col, col * vec3(1.18, 1.05, 0.7), drier * 0.6);
            col *= 1.0 + farS * 0.3 * weave - damper * 0.14;
          } else if (type > 4.5 && type < 5.5) {
            // stubble
            col *= 1.0 + (farS * 0.35 + farP.y * 0.16) * weave;
          }
        }`;
