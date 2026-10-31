import * as THREE from "three";

// Harvest wear, so nothing looks fresh from the factory. One patch, chained onto a material's
// own onBeforeCompile the way the moving-machine shadows are:
//  machine  – mud and grime thickest near the ground, dust settled on every upward face, in
//             blotches that ride with the machine (object space), dulling the paint;
//  galv     – galvanising gone dull and mottled, with faint rain streaks down it;
//  painted  – painted steel and cladding faded a little, unevenly;
//  concrete – oil and tyre stains in broad blotches.
// The noise is a cheap value noise; the amounts are kept low, so it reads as use, not decay.

export type Wear = "machine" | "galv" | "painted" | "concrete";

const noise = /* glsl */ `
varying vec3 vWearPos;
varying vec3 vWearN;
varying vec3 vWearW;
uniform float uWear;
float wHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const shade: Record<Wear, string> = {
  machine: /* glsl */ `
    float low = 1.0 - smoothstep(0.2, 2.0, vWearPos.y);
    float n = wNoise(vWearPos * 1.6) * 0.6 + wNoise(vWearPos * 5.5) * 0.4;
    float splash = low * (0.45 + 0.8 * n);
    float up = smoothstep(0.5, 0.95, normalize(vWearN).y) * (0.45 + 0.7 * wNoise(vWearPos * 2.7 + 3.1));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.43, 0.33), clamp(splash * 0.75 * uWear, 0.0, 0.75));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.35, 0.24), clamp(up * 0.36 * uWear, 0.0, 0.5));
    diffuseColor.rgb *= 1.0 - (wNoise(vWearPos * 14.0) - 0.5) * 0.06 * uWear;
    wearRough = clamp(splash * 0.55 + up * 0.5, 0.0, 1.0) * uWear;`,
  galv: /* glsl */ `
    float m = wNoise(vWearW * 0.35) * 0.6 + wNoise(vWearW * 1.4) * 0.4;
    float streak = wNoise(vec3((vWearW.x + vWearW.z) * 2.6, vWearW.y * 0.1, 0.0));
    float dull = smoothstep(0.35, 0.9, m) * 0.55 + smoothstep(0.55, 0.95, streak) * 0.45;
    diffuseColor.rgb *= 1.0 - dull * 0.24 * uWear;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.96, 0.92, 0.84), smoothstep(0.5, 1.0, m) * 0.6 * uWear);
    wearRough = dull * 0.45 * uWear;`,
  painted: /* glsl */ `
    float m = wNoise(vWearW * 0.4) * 0.6 + wNoise(vWearW * 1.7) * 0.4;
    float streak = wNoise(vec3((vWearW.x + vWearW.z) * 2.2, vWearW.y * 0.12, 5.0));
    float fade = smoothstep(0.4, 0.95, m) * 0.6 + smoothstep(0.6, 0.97, streak) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.88, 0.85, 0.8), fade * 0.7 * uWear);
    wearRough = fade * 0.3 * uWear;`,
  concrete: /* glsl */ `
    float b = wNoise(vWearW * 0.16) * 0.6 + wNoise(vWearW * 0.8) * 0.4;
    float stain = smoothstep(0.52, 0.85, b);
    diffuseColor.rgb *= 1.0 - stain * 0.28 * uWear;
    diffuseColor.rgb *= 1.0 - (wNoise(vWearW * 6.0) - 0.5) * 0.08 * uWear;`,
};

/** Let a material show harvest wear of the given kind. Chains onto any onBeforeCompile already set. */
export function weathered<T extends THREE.MeshStandardMaterial>(m: T, kind: Wear, amount = 1): T {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey.call(m);
  m.customProgramCacheKey = () => key + "|wear-" + kind;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uWear = { value: amount };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWearPos;\nvarying vec3 vWearN;\nvarying vec3 vWearW;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWearPos = position;\nvWearN = normal;\nvWearW = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + noise)
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat wearRough = 0.0;\n{" + shade[kind] + "\n}")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, wearRough);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - wearRough * 0.6;");
  };
  return m;
}
