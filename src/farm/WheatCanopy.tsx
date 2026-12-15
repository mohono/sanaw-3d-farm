import { REAL } from "../real/flag";
import { useMemo } from "react";
import * as THREE from "three";
import { fieldA } from "./layout";
import { harvestGLSL, harvestUniform } from "./harvest";
import { groundAt } from "../land/terrain";
import { rng } from "../land/Wheat";
import { tex } from "../land/textures";
import { wind, windGLSL } from "../land/wind";
import { receiveMovingShadow } from "../kit/movingShadow";
import { sunDirection } from "../land/SkyDome";
import canopyData from "../real/canopy.json";

// Field A's standing wheat as a sheet at ear height. Painted on the ground, a crop looks like
// a flat field fenced by its own edge tufts the moment the camera comes down; raised to where
// the ears are, the walls of stalks at its edges become its sides. The sheet is cut away by the
// harvest mask (so it shrinks pass by pass behind the combine) and at the tramlines, where the
// sprayer's wheels leave two bare lanes every 20 m.

/** Ear height above the ground (the tufts' heads reach a little higher). The realistic version's sheet is the crop's top: its relief is carved down from there. */
const EARS = REAL ? 1.05 : 0.8;
const f = (n: number) => n.toFixed(3);

/** Metres covered by one repeat of the ears texture. */
const EAR_TILE = 0.6;

/**
 * The crop seen from above, tileable: hundreds of ears leaning with the wind, each with its
 * awns, over the dark depth of the stalks between them. Returns the texture and its mean colour,
 * so the canopy can keep the field's overall tone at any distance.
 */
function earsTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(17);
  const m = S / EAR_TILE;
  g.fillStyle = "#4a3b1f";
  g.fillRect(0, 0, S, S);
  const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -40 && x + dx < S + 40 && y + dy > -40 && y + dy < S + 40) draw(x + dx, y + dy);
  };
  for (let i = 0; i < 300; i++) {
    const x = r() * S, y = r() * S;
    const a = 0.6 + (r() - 0.5) * 1.3; // most ears nod the same way
    const len = (0.07 + r() * 0.035) * m, w = (0.011 + r() * 0.005) * m;
    const l = 0.7 + r() * 0.45;
    wrap(x, y, (px, py) => {
      g.save();
      g.translate(px, py);
      g.rotate(a);
      g.fillStyle = `rgb(${Math.round(214 * l)},${Math.round(172 * l)},${Math.round(98 * l)})`;
      g.beginPath();
      g.ellipse(0, 0, len / 2, w, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(${Math.round(230 * l)},${Math.round(195 * l)},${Math.round(125 * l)},0.55)`;
      g.lineWidth = 0.8;
      for (let k = 0; k < 5; k++) {
        const t = (k / 4 - 0.5) * len;
        g.beginPath();
        g.moveTo(t, 0);
        g.lineTo(t + len * 0.45, (r() - 0.5) * w * 4);
        g.stroke();
      }
      g.restore();
    });
  }
  const px = g.getImageData(0, 0, S, S).data;
  const mean = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += (px[i + k] / 255) ** 2.2;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return { texture: t, mean: mean.map((v) => v / (S * S)) as [number, number, number] };
}

/** Dev only: `?relief=0` shows the Blender tile on the flat sheet, for A/B views. */
const RELIEF = !(import.meta.env.DEV && new URLSearchParams(location.search).get("relief") === "0");
/** Dev only: `?oldears` keeps the drawn ears texture, for before/after views. */
const OLD_EARS = import.meta.env.DEV && new URLSearchParams(location.search).has("oldears");
const USE_TILE = REAL && !OLD_EARS;

function tileTexture(url: string, color: boolean) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * The realistic version's crop, from the Blender tile (tools/crop/canopy.py): real plants seen from a drone's angle.
 * Near the camera a short march through the tile's height map finds which plant the eye really lands on, and a few
 * steps toward the sun find whether a neighbour shades it. Everything is normalised to the tile's mean, so the field
 * keeps the tone the shader above gives it at any distance.
 */
const tileGLSL = /* glsl */ `
uniform sampler2D uTile, uTileNH;
uniform vec3 uCamW;
const float TILE = ${f(canopyData.tile)};
const vec3 TILE_MEAN = vec3(${canopyData.mean.map(f).join(", ")});
const vec2 TILE_NMEAN = vec2(${canopyData.normalMean.map(f).join(", ")});
const float RELIEF_DEPTH = 0.22;
const vec3 SUN_W = vec3(${sunDirection().toArray().map(f).join(", ")});
// page x runs along the tile's width and the tile's far edge is toward -z, as it was rendered
vec2 tileUv(vec2 q) { return vec2(q.x, -q.y) / TILE; }
// how far below the crop's top the surface lies here, 0 (top) .. 1 (the floor of the relief)
float tileDepth(vec2 uv, vec2 gx, vec2 gy) {
  float h = textureGrad(uTileNH, uv, gx, gy).b;
  return 1.0 - smoothstep(0.32, 0.8, h);
}`;

const tileMain = /* glsl */ `
vec2 tuv0 = tileUv(vW.xz);
vec2 tgx = dFdx(tuv0), tgy = dFdy(tuv0);
vec2 hit = vW.xz;
float cropSun = 1.0;
vec3 cropN = vec3(0.0, 1.0, 0.0);
float pixelM = sqrt(abs(dFdx(vW.x) * dFdy(vW.z) - dFdx(vW.z) * dFdy(vW.x)));
float reliefOn = ${RELIEF ? "1.0 - smoothstep(0.018, 0.05, pixelM)" : "0.0"};
if (reliefOn > 0.0) {
  // down through the height map along the view: a steep view moves little, a shallow one a long way
  vec3 ray = normalize(vW - uCamW);
  vec2 stepXZ = ray.xz / max(-ray.y, 0.12) * RELIEF_DEPTH * reliefOn;
  const int STEPS = 10;
  float d = 0.0, prevD = 0.0, prevS = 0.0;
  // a different start each pixel and frame turns the march's stepping into fine grain, which the camera's frame blending smooths away
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + dither) / float(STEPS);
    d = tileDepth(tileUv(vW.xz + stepXZ * s), tgx, tgy);
    if (s >= d) {
      float a = prevS - prevD, b = s - d;
      s = mix(prevS, s, clamp(a / max(a - b, 1e-4), 0.0, 1.0));
      hit = vW.xz + stepXZ * s;
      break;
    }
    prevD = d;
    prevS = s;
    hit = vW.xz + stepXZ * s;
  }
  // toward the sun: is a neighbour in the way of this point?
  vec2 huv = tileUv(hit);
  float here = tileDepth(huv, tgx, tgy);
  float shade = 0.0;
  for (int i = 1; i <= 4; i++) {
    float t = float(i) / 4.0;
    vec2 q = hit + SUN_W.xz / max(SUN_W.y, 0.1) * RELIEF_DEPTH * here * t;
    shade = max(shade, smoothstep(0.02, 0.2, here * (1.0 - t) - tileDepth(tileUv(q), tgx, tgy)));
  }
  cropSun = mix(1.0, 1.0 - 0.75 * shade, reliefOn);
}
vec4 tileNH = textureGrad(uTileNH, tileUv(hit), tgx, tgy);
vec2 tn = (tileNH.rg - TILE_NMEAN) * 2.0;
// the tile's own up is its z; its y is away from the camera it was rendered from, which is -z on the page
cropN = normalize(vec3(tn.x, 1.0, -tn.y) * vec3(0.55, 1.0, 0.55));`;

function canopyGeometry() {
  const res = 2;
  const w = fieldA.x1 - fieldA.x0, d = fieldA.liveZ1 - fieldA.z0;
  const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / res), Math.ceil(d / res)).rotateX(-Math.PI / 2).translate((fieldA.x0 + fieldA.x1) / 2, 0, (fieldA.z0 + fieldA.liveZ1) / 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)) + EARS);
  g.computeVertexNormals();
  return g;
}

function canopyMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: tex("withered_grass", "diff"), roughness: 0.9 });
  const ears = earsTexture();
  const tile = USE_TILE ? tileTexture(import.meta.env.BASE_URL + "real/crop/wheat/colour.jpg", true) : null;
  const tileNH = USE_TILE ? tileTexture(import.meta.env.BASE_URL + "real/crop/wheat/nh.png", false) : null;
  const camW = { value: new THREE.Vector3() };
  m.onBeforeRender = (_r, _s, camera) => void camW.value.copy(camera.position);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: tile };
    sh.uniforms.uTileNH = { value: tileNH };
    sh.uniforms.uCamW = camW;
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uEars = { value: ears.texture };
    sh.uniforms.uHarvest = harvestUniform;
    sh.uniforms.uGrass = { value: tex("leafy_grass", "diff") };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform sampler2D uGrass, uEars;
        const vec3 EARS_MEAN = vec3(${ears.mean.map(f).join(", ")});
        varying vec3 vW;
        ${windGLSL}
        ${harvestGLSL}
        ${USE_TILE ? tileGLSL : ""}`,
      )
      .replace(
        "#include <map_fragment>",
        `${USE_TILE ? tileMain : "vec2 hit = vW.xz;"}
        vec2 p = hit;
        if (harvestCutAt(p) > 0.5) discard;
        // tramlines: two bare wheel lanes every 20 m, along the drill rows (z)
        float tm = mod(p.x - ${f(fieldA.x0)}, 20.0);
        if (abs(abs(tm - 10.0) - 0.9) < 0.26) discard;
        // the same ripe-wheat colouring the ground used to carry, so the hero view keeps its look
        vec3 strawC = texture2D(map, p * 0.14).rgb;
        ${REAL ? `
        // from the air the texture's 7 m repeat would show as cloth: it fades to its mean as pixels widen, and long
        // drilling and spraying streaks, never repeating, carry the crop instead
        vec2 pdx = dFdx(p), pdy = dFdy(p);
        float pm = sqrt(abs(pdx.x * pdy.y - pdx.y * pdy.x));
        strawC = mix(strawC, textureLod(map, vec2(0.5), 12.0).rgb, smoothstep(0.03, 0.2, pm));
        float streak = texture2D(map, vec2(p.x * 0.31, p.y * 0.0033)).g * 0.6 + texture2D(uGrass, vec2(p.x * 0.083, p.y * 0.0019)).g * 0.4;
        strawC *= 0.74 + 1.05 * streak;` : ""}
        vec3 c = mix(strawC * vec3(1.3, 1.0, 0.45), vec3(0.8, 0.58, 0.26), 0.55);
        float macro = texture2D(map, p * 0.0014).r * 0.6 + texture2D(uGrass, p * 0.0046).g * 0.4;
        c *= 0.86 + 0.3 * macro;
        c = mix(c, c * vec3(0.92, 1.0, 0.72), smoothstep(0.55, 0.85, texture2D(map, p * 0.0082).r) * 0.6);
        c = mix(c, c * vec3(1.06, 0.9, 0.7), smoothstep(0.5, 0.8, texture2D(uGrass, p * 0.0194).g) * 0.5);
        // the ears and the dark depth between them, normalised so the field keeps its tone from afar
        // (two samples at different scales and angles, so the tile never shows as a grid)
        vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
        ${USE_TILE
          // the tile, with a second copy shifted along the rows and blended in by patches so it never shows as a grid
          ? `float tw = smoothstep(0.42, 0.58, texture2D(map, p * 0.031).g);
             vec3 tileC = mix(textureGrad(uTile, tileUv(p), tgx, tgy).rgb, textureGrad(uTile, tileUv(p) + vec2(0.37, 0.61), tgx, tgy).rgb, tw * (1.0 - reliefOn));
             c *= tileC / TILE_MEAN;`
          : `c *= (texture2D(uEars, p / ${f(EAR_TILE)}).rgb + texture2D(uEars, q / ${f(EAR_TILE * 1.37)} + 0.31).rgb) * 0.5 / EARS_MEAN;`}
        c *= 1.0 + gustAt(p, uTime) * 0.1;
        diffuseColor.rgb *= c * 1.1;`,
      )
      // the relief's own normal and its small shadows
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${USE_TILE ? "normal = normalize((viewMatrix * vec4(cropN, 0.0)).xyz);" : ""}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        ${USE_TILE ? "reflectedLight.directDiffuse *= cropSun; reflectedLight.directSpecular *= cropSun;" : ""}`);
  };
  return receiveMovingShadow(m);
}

export function WheatCanopy() {
  const geometry = useMemo(canopyGeometry, []);
  const material = useMemo(canopyMaterial, []);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
