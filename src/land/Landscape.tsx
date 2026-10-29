import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "./config";
import { heightAt } from "./terrain";
import { fieldMaps, nearRect, STEP } from "./fieldMap";
import { tex } from "./textures";
import { wind, windGLSL } from "./wind";
import { cloudClock } from "./clouds";

/** Metres per repeat of the scanned detail textures. */
const DETAIL = 5;

function terrainGeometry() {
  const g = new THREE.PlaneGeometry(world.size, world.size, world.segments, world.segments).rotateX(-Math.PI / 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

/**
 * Ground shader. Reads the field map and paints every patch from scanned textures plus
 * the marks real fields carry when seen from above:
 *  - wheat: drill rows, tramlines (paired tyre lines every 20 m), gusts rolling across
 *  - stubble: straw windrows left by the combine, tramlines, stubble rows
 *  - track: dirt with two darker tyre ruts and a grassy middle (painted in the map)
 */
function groundMaterial() {
  const maps = fieldMaps();
  const m = new THREE.MeshStandardMaterial({ map: maps.far, roughness: 0.97 });
  const uniforms = {
    uGrass: { value: tex("leafy_grass", "diff") },
    uStraw: { value: tex("withered_grass", "diff") },
    uSoil: { value: tex("farm_soil", "diff") },
    uWorld: { value: world.size },
    uNear: { value: maps.near },
    uNearRect: { value: new THREE.Vector4(nearRect.x0, nearRect.z0, nearRect.w, nearRect.d) },
    uDetail: { value: world.size / DETAIL },
    uTime: wind.uniforms.uTime,
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uGrass, uStraw, uSoil, uNear;
        uniform float uWorld, uDetail, uTime;
        uniform vec4 uNearRect;
        ${windGLSL}
        // a soft line of width w (metres) every 'period' metres along coordinate x, fading out below a pixel
        float lines(float x, float period, float offset, float w) {
          float d = abs(fract(x / period + 0.5) * period - period * 0.5 - offset);
          float aa = fwidth(x) * 1.5;
          return (1.0 - smoothstep(w * 0.5, w * 0.5 + aa, d)) * clamp(1.0 - fwidth(x) / w * 0.6, 0.0, 1.0);
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `vec4 F = texture2D(map, vMapUv);
        vec2 wxz = vec2(vMapUv.x * uWorld - uWorld * 0.5, uWorld * 0.5 - vMapUv.y * uWorld);
        vec2 nuv = vec2((wxz.x - uNearRect.x) / uNearRect.z, 1.0 - (wxz.y - uNearRect.y) / uNearRect.w);
        if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) F = texture2D(uNear, nuv);

        float rv = F.r * 255.0;
        float type = floor(rv / ${STEP.toFixed(1)} + 0.5);
        if (abs(rv - type * ${STEP.toFixed(1)}) > 4.0) type = 0.0;
        float ang = F.g * 3.14159;
        float lightVar = 0.8 + F.b * 0.5;
        vec2 duv = vMapUv * uDetail;
        vec2 dir = vec2(cos(ang), sin(ang));
        float rows = dot(wxz, dir);

        // --- shared, cheap terms (anything using derivatives stays outside the branches) ---
        float fade = clamp(1.0 - fwidth(rows * 4.2) * 0.9, 0.0, 1.0);
        float drill = mix(0.5, 0.5 + 0.5 * sin(rows * 4.2), fade);
        float furrowFade = clamp(1.0 - fwidth(rows * 7.5) * 0.9, 0.0, 1.0);
        float furrow = mix(0.5, 0.5 + 0.5 * sin(rows * 7.5), furrowFade);
        float tram = max(lines(rows, 20.0, 0.9, 0.5), lines(rows, 20.0, -0.9, 0.5)); // tyre tracks every 20 m
        float along = dot(wxz, vec2(dir.y, -dir.x));
        float underRow = lines(rows, 5.0, 0.0, 1.5);
        float mowStripe = lines(wxz.y, 7.0, 0.0, 3.5);
        #define DTEX(t, s) texture2D(t, duv * (s))
        #define MTEX(t, s) texture2D(t, vMapUv * (s))
        float speck = DTEX(uStraw, 3.1).g;
        float macro = MTEX(uStraw, 7.0).r * 0.6 + MTEX(uGrass, 23.0).g * 0.4;
        float windrow = lines(rows + sin(along * 0.05) * 0.8 + sin(along * 0.31) * 0.25, 9.0, 0.0, 1.6 + speck * 0.8);

        // --- each pixel computes only its own surface (types are large, coherent patches) ---
        vec3 col;
        if (type < 0.5 || type > 7.5) {
          vec3 grassC = DTEX(uGrass, 1.0).rgb * vec3(0.72, 0.95, 0.5);
          grassC *= 0.82 + 0.36 * macro;
          grassC = mix(grassC, grassC * vec3(1.12, 1.0, 0.7), smoothstep(0.45, 0.75, macro));
          col = grassC;
          if (type > 7.5) {
            // orchard: mown grass alleys with a bare strip under each tree row
            col = grassC * vec3(1.04, 1.1, 0.92) * (0.94 + 0.12 * mowStripe);
            col = mix(col, DTEX(uSoil, 0.6).rgb * vec3(0.92, 0.82, 0.7) * (0.9 + 0.2 * speck), underRow * 0.85);
          }
        } else if (type < 1.5) {
          // wheat: golden heads, patchy ripeness, darker tramlines, rolling gust waves
          vec3 strawC = DTEX(uStraw, 0.7).rgb;
          col = mix(strawC * vec3(1.3, 1.0, 0.45), vec3(0.8, 0.58, 0.26), 0.55) * (0.86 + 0.14 * drill);
          col *= 0.84 + 0.3 * macro;
          col = mix(col, col * vec3(0.92, 1.0, 0.72), smoothstep(0.55, 0.85, MTEX(uStraw, 41.0).r) * 0.6);
          col = mix(col, col * vec3(1.06, 0.9, 0.7), smoothstep(0.5, 0.8, MTEX(uGrass, 97.0).g) * 0.5);
          col *= 1.0 + gustAt(wxz, uTime) * 0.1;
          if (tram > 0.001) {
            float tramVar = 0.35 + 0.3 * texture2D(uStraw, vec2(rows * 0.002, along * 0.01)).r;
            col = mix(col, DTEX(uSoil, 0.6).rgb * vec3(0.8, 0.7, 0.58), tram * tramVar);
          }
        } else if (type < 5.5 && type > 4.5) {
          // stubble: pale chopped-straw windrows over short stubble and bare soil
          vec3 strawC = DTEX(uStraw, 0.7).rgb;
          vec3 soilC = DTEX(uSoil, 0.6).rgb;
          float wr = windrow * smoothstep(0.25, 0.6, texture2D(uStraw, vec2(along, rows) * 0.013).r);
          col = mix(soilC * vec3(1.08, 0.95, 0.78), strawC * vec3(1.35, 1.14, 0.74), 0.55 + 0.25 * drill) * (0.92 + 0.2 * speck) * (0.9 + 0.2 * macro);
          col = mix(col, strawC * vec3(1.4, 1.18, 0.8), wr * 0.35);
          col = mix(col, soilC * vec3(0.7, 0.6, 0.5), tram * 0.6);
        } else {
          vec3 soilC = DTEX(uSoil, 0.6).rgb;
          if (type < 2.5) col = soilC * vec3(0.95, 0.85, 0.75) * (0.72 + 0.28 * furrow); // ploughed
          else if (type < 3.5) col = mix(soilC * 0.8, DTEX(uGrass, 1.0).rgb * vec3(0.68, 1.04, 0.4), smoothstep(0.25, 0.6, drill)); // green crop
          else if (type < 4.5) col = mix(soilC, vec3(0.7, 0.6, 0.46), 0.55) * (0.92 + 0.16 * speck); // track
          else if (type < 6.5) col = mix(soilC * vec3(1.08, 0.98, 0.84), vec3(0.66, 0.58, 0.46), 0.35) * (0.85 + 0.3 * speck) * (0.9 + 0.2 * macro); // yard
          else col = mix(soilC, vec3(0.62, 0.55, 0.45), 0.3) * 0.82; // rut
        }
        col *= (type < 0.5 || type > 6.5) ? 1.0 : lightVar;
        diffuseColor.rgb *= col;`,
      );
  };
  return m;
}

/** The farmland: hand-drawn fields near the farm, patchwork beyond, fading into the haze. */
export function Landscape() {
  const geometry = useMemo(terrainGeometry, []);
  const material = useMemo(groundMaterial, []);
  useFrame((s) => (wind.uniforms.uTime.value = cloudClock.x = s.clock.elapsedTime));
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
