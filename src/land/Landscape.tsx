import { REAL } from "../real/flag";
import { realGroundGLSL } from "../real/ground";
import stubbleData from "../real/stubble.json";
import { GROUND_CARDS } from "./Wheat";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "./config";
import { expansion, grazing, sheepField } from "../animal/layout";
import { heightAt } from "./terrain";
import { fieldMaps, nearRect, STEP } from "./fieldMap";
import { tex } from "./textures";
import { wind, windGLSL } from "./wind";
import { cloudClock } from "./clouds";
import { farGroundGLSL, farMarksGLSL } from "./farGround";
import { harvestGLSL, harvestUniform } from "../farm/harvest";
import { ploughGLSL, ploughUniform } from "../farm/plough";
import { yardLane } from "../farm/layout";
import { sunDirection } from "./SkyDome";
import { receiveMovingShadow } from "../kit/movingShadow";

/** The grain trucks' lane through the yard (its wheel tracks are worn into the pad). */
const LANE_Z = yardLane.z;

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
 *  - Field A's wheat turns to fresh stubble wherever the harvest mask says it has been cut,
 *    with the straw windrow the combine drops down each pass and its pressed track pair
 *  - and that stubble turns to fresh earth wherever the plough mask says it has been turned,
 *    each furrow slice leaning over the last and catching the low sun on its crest
 */
/** The cut field from real geometry (tools/crop/ground.py), a seamless tile, in the realistic version. */
function stubbleTile() {
  const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + "real/crop/ground/stubble.jpg");
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function groundMaterial() {
  const maps = fieldMaps();
  const sun = sunDirection();
  const sunXZ = new THREE.Vector2(sun.x, sun.z).normalize();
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
    uHarvest: harvestUniform,
    uPlough: ploughUniform,
    uStubTile: { value: GROUND_CARDS ? stubbleTile() : null },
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
        uniform sampler2D uStubTile;
        const vec3 STUB_MEAN = vec3(${stubbleData.mean.map((v) => v.toFixed(4)).join(", ")});
        ${windGLSL}
        ${harvestGLSL}
        ${ploughGLSL}
        ${farGroundGLSL}
        const vec2 SUN_XZ = vec2(${sunXZ.x.toFixed(4)}, ${sunXZ.y.toFixed(4)});
        // a soft line of width w (metres) every 'period' metres along coordinate x. Below a pixel it thins to the share of
        // the pixel it covers, as in a photo, and goes only when its repeats come too close together to draw without shimmering
        float lines(float x, float period, float offset, float w) {
          float d = abs(fract(x / period + 0.5) * period - period * 0.5 - offset);
          float f = fwidth(x);
          float aa = f * 1.5;
          return (1.0 - smoothstep(w * 0.5, w * 0.5 + aa, d)) * max(1.0 - f / w * 0.6, w / (w + aa)) * clamp(period / (f * 4.0) - 0.5, 0.0, 1.0);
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
        float underRow = lines(rows, 3.5, 0.0, 1.3);
        float mowStripe = lines(wxz.x, 7.0, 1.75, 2.2);
        // the repeating textures fade to their average colour (the top of the mip chain) as a pixel comes to cover more ground
        float weave = smoothstep(0.1, 0.4, pixelMetres(wxz));
        float farS = farStreak(rows, along);
        vec2 farP = farPatch(wxz);
        #define DTEX(t, s) mix(texture2D(t, duv * (s)), textureLod(t, vec2(0.5), 12.0), weave)
        #define MTEX(t, s) texture2D(t, vMapUv * (s))
        float speck = DTEX(uStraw, 3.1).g;
        float macro = MTEX(uStraw, 7.0).r * 0.6 + MTEX(uGrass, 23.0).g * 0.4;
        float windrow = lines(rows + sin(along * 0.05) * 0.8 + sin(along * 0.31) * 0.25, 9.0, 0.0, 1.6 + speck * 0.8);
        // the live harvest: the windrow down the middle of each combine path and the track pair either side
        vec2 hPath = harvestPath(wxz);
        float hAA = min(fwidth(hPath.x), 0.6);
        float hAcross = hPath.x + sin((wxz.x + wxz.y) * 0.05) * 0.35 + sin((wxz.x - wxz.y) * 0.23) * 0.12;
        float hWindrow = 1.0 - smoothstep(0.5, 0.75 + hAA, abs(hAcross) - speck * 0.15);
        float hTrack = 1.0 - smoothstep(0.34, 0.42 + hAA, abs(abs(hPath.x) - 1.6));
        vec2 hFw = fwidth(wxz);
        // the plough's lines, not quite ruler straight: the open furrow between its strips; and how far a slice leans at this pixel, for the light
        float plZ = wxz.y + sin(wxz.x * 0.045) * 0.2 + sin(wxz.x * 0.19) * 0.05;
        float plDead = lines(plZ, PL_W, 0.0, 0.22);
        float plTilt = 0.0;
        // the cut field's real detail: normalised to its mean, so the field's colours stay what they are below
        // (two copies, shifted along the rows and blended by patches, so the tile never shows as a grid)
        vec3 stubM = vec3(1.0);
        float tread = 0.0;
        ${GROUND_CARDS ? `{
          vec2 stUv = vec2(rows, along) / ${stubbleData.tile.toFixed(4)};
          vec3 stA = texture2D(uStubTile, stUv).rgb, stB = texture2D(uStubTile, stUv + vec2(0.37, 0.61)).rgb;
          stubM = mix(vec3(1.0), mix(stA, stB, smoothstep(0.42, 0.58, MTEX(uStraw, 31.0).g)) / STUB_MEAN, 0.85);
          // patches of thicker and thinner straw and paler soil, at scales far too large to repeat in view: normalised to about 1
          stubM *= 0.68 + 0.32 * (MTEX(uStraw, 61.0).g / 0.304 * 0.55 + MTEX(uGrass, 113.0).g / 0.236 * 0.45);
          // the lugs of the machines' tyres, pressed into their tracks
          float tr = (along + abs(abs(hPath.x) - 1.6) * 1.4) * 9.0;
          tread = (0.5 + 0.5 * sin(tr)) * clamp(1.0 - fwidth(tr) * 0.9, 0.0, 1.0);
        }` : ""}

        // --- each pixel computes only its own surface (types are large, coherent patches) ---
        vec3 col;
        if (type < 0.5 || abs(type - 8.0) < 0.5) {
          vec3 grassC = DTEX(uGrass, 1.0).rgb * vec3(0.72, 0.95, 0.5);
          grassC *= 0.82 + 0.36 * macro;
          grassC = mix(grassC, grassC * vec3(1.12, 1.0, 0.7), smoothstep(0.45, 0.75, macro));
          col = grassC;
          if (abs(type - 8.0) < 0.5) {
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
          // cut by the combine: short pale stubble, the straw windrow, the pressed tracks
          float hCut = harvestCut(wxz, hFw);
          if (hCut > 0.001) {
            vec3 soilC = DTEX(uSoil, 0.6).rgb;
            // the front of the field was baled days ago: greyer stubble, only a trace of each windrow left
            float baled = step(1.5, hPath.y);
            // in the live block, where the baler has been: the windrow gone, the stubble still fresh
            float picked = max(baled, harvestBaledAt(wxz) * step(hPath.y, 0.5));
            // where the real stubble tile carries the detail, the old repeating textures give only their colour: their marks showed as a grid
            ${GROUND_CARDS ? `vec3 stStraw = textureLod(uStraw, vec2(0.5), 12.0).rgb, stSoil = textureLod(uSoil, vec2(0.5), 12.0).rgb; float stSpeck = 0.5;` : `vec3 stStraw = strawC, stSoil = soilC; float stSpeck = speck;`}
            vec3 stub = mix(stSoil * vec3(1.1, 0.98, 0.8), stStraw * vec3(1.55, 1.32, 0.88), 0.74 + 0.16 * drill) * (0.95 + 0.18 * stSpeck) * (0.92 + 0.16 * macro);
            // pressed flat in the machines' tracks, the stubs and straw lose their relief
            stub *= mix(stubM, vec3(1.0), hTrack * 0.75);
            stub *= 1.0 - hTrack * tread * 0.22;
            stub = mix(stub, vec3(dot(stub, vec3(0.33))) * vec3(1.05, 1.0, 0.92), baled * 0.25);
            stub = mix(stub, stStraw * vec3(1.72, 1.46, 0.98) * stubM * (0.9 + 0.25 * stSpeck), hWindrow * mix(0.85, 0.16, picked));
            stub = mix(stub, stub * vec3(0.8, 0.76, 0.7), hTrack * mix(0.5, 0.28, baled));
            stub = mix(stub, soilC * vec3(0.8, 0.7, 0.58), tram * 0.4);
            // the standing crop's edge throws a long shadow over the fresh stubble in this low sun
            if (baled < 0.5) stub *= 1.0 - 0.36 * harvestShade(wxz, SUN_XZ);
            col = mix(col, stub, hCut);
            // turned by the plough: dark fresh earth in furrow slices 0.4 m across (fading out before a slice drops below a pixel)
            float pl = ploughedCut(wxz, hFw);
            if (pl > 0.001) {
              float slice = fract(plZ / 0.4);
              float sharp = clamp(1.0 - hFw.y / 0.13, 0.0, 1.0);
              float crest = slice < 0.7 ? slice / 0.7 : (1.0 - slice) / 0.3;
              float clods = DTEX(uSoil, 2.7).r;
              vec3 earth = mix(soilC * vec3(1.05, 0.92, 0.8), vec3(dot(soilC, vec3(0.33))), 0.3) * 1.3 * (0.86 + 0.3 * macro) * (0.8 + 0.4 * clods);
              earth *= mix(1.0, (0.7 + 0.45 * crest) * (0.78 + 0.44 * DTEX(uSoil, 1.1).g), sharp);
              earth *= 1.0 - plDead * 0.3;
              col = mix(col, earth, pl);
              plTilt = (slice < 0.7 ? 0.09 : -0.21) * sharp * pl;
            }
          }
        } else if (type < 5.5 && type > 4.5) {
          // stubble: pale chopped-straw windrows over short stubble and bare soil
          vec3 strawC = DTEX(uStraw, 0.7).rgb;
          vec3 soilC = DTEX(uSoil, 0.6).rgb;
          float wr = windrow * smoothstep(0.25, 0.6, texture2D(uStraw, vec2(along, rows) * 0.013).r);
          ${GROUND_CARDS ? `vec3 stStraw = textureLod(uStraw, vec2(0.5), 12.0).rgb, stSoil = textureLod(uSoil, vec2(0.5), 12.0).rgb; float stSpeck = 0.5;` : `vec3 stStraw = strawC, stSoil = soilC; float stSpeck = speck;`}
          col = mix(stSoil * vec3(1.08, 0.95, 0.78), stStraw * vec3(1.35, 1.14, 0.74), 0.55 + 0.25 * drill) * (0.92 + 0.2 * stSpeck) * (0.9 + 0.2 * macro);
          col = mix(col, stStraw * vec3(1.4, 1.18, 0.8), wr * 0.35);
          col *= stubM;
          col = mix(col, soilC * vec3(0.7, 0.6, 0.5), tram * 0.6);
        } else if (type > 8.5) {
          vec3 soilC = DTEX(uSoil, 0.6).rgb;
          // maize: only seen down the wheel ruts and between the canopy's rows (the canopy is its own mesh): shaded soil and fallen leaves
          if (type < 9.5) col = mix(soilC * vec3(0.72, 0.64, 0.54), DTEX(uGrass, 1.0).rgb * vec3(0.5, 0.62, 0.3), 0.35 + 0.3 * speck) * 0.72;
          // pads: compacted gravel, warm limestone grey with darker tyre-worn patches
          else {
            col = mix(soilC * vec3(1.16, 1.02, 0.84), vec3(0.72, 0.63, 0.5), 0.42) * (0.84 + 0.3 * speck) * (0.9 + 0.18 * macro);
            // the grain trucks' wheel tracks worn into the yard: the lane, the turn in at the west gate, the turn out at the east end
            float tw = 0.0;
            if (wxz.x > 94.0 && wxz.x < 336.0 && wxz.y > -176.0 && wxz.y < -136.0) {
              float wheel = 1.0 - smoothstep(0.16, 0.42, abs(abs(wxz.y - ${LANE_Z.toFixed(1)}) - 1.0));
              tw = wheel * smoothstep(102.0, 106.0, wxz.x) * (1.0 - smoothstep(316.0, 320.0, wxz.x));
              if (wxz.x < 104.0 && wxz.y < -150.0) tw = max(tw, 1.0 - smoothstep(0.16, 0.42, abs(abs(length(wxz - vec2(104.0, ${(LANE_Z + 10).toFixed(1)})) - 9.0) - 1.0)));
              if (wxz.x > 318.0 && wxz.y < ${(LANE_Z + 14).toFixed(1)}) tw = max(tw, 1.0 - smoothstep(0.16, 0.42, abs(abs(length(wxz - vec2(318.0, ${(LANE_Z + 14).toFixed(1)})) - 14.0) - 1.0)));
            }
            col *= 1.0 - tw * (0.13 + 0.14 * speck);
          }
        } else {
          vec3 soilC = DTEX(uSoil, 0.6).rgb;
          if (type < 2.5) col = soilC * vec3(0.95, 0.85, 0.75) * (0.72 + 0.28 * furrow); // ploughed
          else if (type < 3.5) col = mix(soilC * 0.8, DTEX(uGrass, 1.0).rgb * vec3(0.68, 1.04, 0.4), mix(0.8, smoothstep(0.25, 0.6, 0.5 + 0.5 * sin(rows * 4.2)), fade)); // green crop: its rows fade out gradually, then the leaves close over the soil
          else if (type < 4.5) col = mix(soilC, vec3(0.7, 0.6, 0.46), 0.55) * (0.92 + 0.16 * speck); // track
          else if (type < 6.5) col = mix(soilC * vec3(1.08, 0.98, 0.84), vec3(0.66, 0.58, 0.46), 0.35) * (0.85 + 0.3 * speck) * (0.9 + 0.2 * macro); // yard
          else col = mix(soilC, vec3(0.62, 0.55, 0.45), 0.3) * 0.82; // rut
        }
        ${REAL ? realGroundGLSL : ""}
        ${expansion ? `// Natural meadow grass in both grazing fields, worn along the fences.
        vec2 pastureMin = vec2(${sheepField.x0.toFixed(1)}, ${grazing.z0.toFixed(1)});
        vec2 pastureMax = vec2(${grazing.x1.toFixed(1)}, ${grazing.z1.toFixed(1)});
        vec2 edge = min(wxz - pastureMin, pastureMax - wxz);
        if (type < 0.5 && min(edge.x, edge.y) >= 0.0) {
          float divider = wxz.x - ${grazing.x0.toFixed(1)};
          float fenceDist = min(min(edge.x, edge.y), abs(divider));
          float wear = 1.0 - smoothstep(0.15, 2.1 + farP.y, fenceDist);
          col *= vec3(0.9, 1.04, 1.0);
          col = mix(col, DTEX(uStraw, 0.7).rgb * vec3(0.96, 0.81, 0.62), 0.65 * wear);
        }` : ""}
        ${farMarksGLSL}
        col *= (type > 0.5 && type < 6.5) ? lightVar : 1.0;
        diffuseColor.rgb *= col;`,
      )
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (plTilt != 0.0) normal = normalize(normal + (viewMatrix * vec4(0.0, 0.0, plTilt, 0.0)).xyz);`);
  };
  return receiveMovingShadow(m);
}

/** The farmland: hand-drawn fields near the farm, patchwork beyond, fading into the haze. */
export function Landscape({ onReady }: { onReady?: () => void }) {
  const geometry = useMemo(terrainGeometry, []);
  const material = useMemo(groundMaterial, []);
  useFrame((s) => (wind.uniforms.uTime.value = cloudClock.x = s.clock.elapsedTime));
  // Fiber ignores undefined props, so explicitly restore Three's default after startup.
  return <mesh geometry={geometry} material={material} receiveShadow onAfterRender={onReady ?? THREE.Mesh.prototype.onAfterRender} />;
}
