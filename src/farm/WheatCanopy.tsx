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

// Field A's standing wheat as a sheet at ear height. Painted on the ground, a crop looks like
// a flat field fenced by its own edge tufts the moment the camera comes down; raised to where
// the ears are, the walls of stalks at its edges become its sides. The sheet is cut away by the
// harvest mask (so it shrinks pass by pass behind the combine) and at the tramlines, where the
// sprayer's wheels leave two bare lanes every 20 m.

/** Ear height above the ground (the tufts' heads reach a little higher). */
const EARS = 0.8;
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
  m.onBeforeCompile = (sh) => {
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
        ${harvestGLSL}`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 p = vW.xz;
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
        c *= (texture2D(uEars, p / ${f(EAR_TILE)}).rgb + texture2D(uEars, q / ${f(EAR_TILE * 1.37)} + 0.31).rgb) * 0.5 / EARS_MEAN;
        c *= 1.0 + gustAt(p, uTime) * 0.1;
        diffuseColor.rgb *= c * 1.1;`,
      );
  };
  return receiveMovingShadow(m);
}

export function WheatCanopy() {
  const geometry = useMemo(canopyGeometry, []);
  const material = useMemo(canopyMaterial, []);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
