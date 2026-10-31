import * as THREE from "three";

// Cloud shadows: big soft patches of shade drifting across the whole land with the wind.
// Every lit material (ground, crops, trees, buildings, vehicles) gets them through one patch
// to three.js's light chunk: the sun's direct light is dimmed wherever a cloud passes over.
// Import this module before anything renders.

/**
 * Shared by reference with every material: three.js copies plain objects in uniforms by
 * reference, so one write per frame reaches them all (a vec2 uniform reads .x and .y).
 */
export const cloudClock = { x: 0, /** how much direct sun a cloud takes away */ y: 0.66 };

/** Drift speed in m/s, along the wind (see wind.ts). */
const SPEED = 5;
/** Typical cloud size in metres. */
const SCALE = 280;

const pars = /* glsl */ `
uniform vec2 cloudTime;
float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Share of direct sunlight reaching a point given in view space (1 = clear sky). */
float cloudShade(vec3 viewPos) {
  vec3 wp = transpose(mat3(viewMatrix)) * (viewPos - viewMatrix[3].xyz);
  vec2 p = (wp.xz - vec2(0.8, 0.6) * cloudTime.x * ${SPEED.toFixed(1)}) / ${SCALE.toFixed(1)};
  float n = cloudNoise(p) * 0.55 + cloudNoise(p * 2.03 + 3.1) * 0.3 + cloudNoise(p * 4.1 + 7.7) * 0.15;
  return 1.0 - smoothstep(0.45, 0.6, n) * cloudTime.y;
}
`;

THREE.ShaderChunk.lights_pars_begin += pars;
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replace("vec3 geometryPosition = - vViewPosition;", "vec3 geometryPosition = - vViewPosition;\nfloat cloudLight = cloudShade( geometryPosition );")
  .replace("getDirectionalLightInfo( directionalLight, directLight );", "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= cloudLight;");
// the sky under a cloud is a little dimmer too (the sun is low, so most light is indirect)
THREE.ShaderChunk.lights_fragment_end += "\nreflectedLight.indirectDiffuse *= mix( 1.0, cloudLight, 0.45 );\n";
for (const lib of [THREE.ShaderLib.standard, THREE.ShaderLib.physical, THREE.ShaderLib.lambert, THREE.ShaderLib.phong])
  (lib.uniforms as Record<string, THREE.IUniform>).cloudTime = { value: cloudClock };

if (import.meta.env.DEV) Object.assign(window, { __clouds: cloudClock });
