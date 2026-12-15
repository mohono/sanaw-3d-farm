import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { REAL } from "../real/flag";
import { ground } from "./config";
import { distToEdge, distToTrack, inPolygon, plots, trackWidth, vergeWidth } from "./layout";
import { groundAt } from "./terrain";
import { wind, windGLSL } from "./wind";
import { harvestGLSL, harvestUniform } from "../farm/harvest";
import { receiveMovingShadow } from "../kit/movingShadow";

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dev only: `?oldears` keeps the drawn wheat, for before/after views. */
const OLD_EARS = import.meta.env.DEV && new URLSearchParams(location.search).has("oldears");
/** The realistic version's cards are real plants from Blender (tools/crop/cards.py): an atlas of this many bunches, side by side. */
export const CARD_CELLS = REAL && !OLD_EARS ? 4 : 1;
/** How much taller the realistic version's cards stand: the crop's relief sheet is its top, and the ears should break over it. */
export const CARD_TALL = CARD_CELLS > 1 ? 1.14 : 1;
/** How much wider its cards are drawn, so the plants keep their true shape. */
export const CARD_WIDE = CARD_CELLS > 1 ? 1.5 : 1;

/** Vertex shader: picks one bunch of the atlas for this card, from a hash of where it stands. */
export const cardCell = (at: string) =>
  CARD_CELLS > 1 ? `vMapUv.x = (vMapUv.x + floor(fract(sin(dot(${at}, vec2(12.9898, 78.233))) * 43758.5453) * ${CARD_CELLS.toFixed(1)})) / ${CARD_CELLS.toFixed(1)};` : "";
/**
 * Fragment shader: far off, the GPU's shrunken copies of a card hold a share of coverage rather than stems and gaps, and any
 * one cut-off would make the card a solid panel or nothing. So the cut-off is a different noise value at each pixel and frame: the
 * card shows the right share of its pixels, its top stays ragged, and the camera's frame blending smooths the grain away.
 */
export const noiseCut = (w: number, h: number) => `{
        vec2 cardPx = vMapUv * vec2(${w.toFixed(1)}, ${h.toFixed(1)});
        float cardLod = log2(max(max(length(dFdx(cardPx)), length(dFdy(cardPx))), 1e-3));
        float cardNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 37.0 * fract(uTime * 13.0), vec2(0.06711056, 0.00583715))));
        if (diffuseColor.a < mix(0.3, 0.2 + 0.42 * cardNoise, smoothstep(0.5, 2.5, cardLod))) discard;
      }
      `;
export const cardAlpha = CARD_CELLS > 1 ? noiseCut(3072, 736) : "";

/** The realistic version's low plants, from Blender (tools/crop/ground.py): an atlas of 8 cells, 4 of grass then 4 of stubs with straw at their feet. */
export const GROUND_CARDS = CARD_CELLS > 1;
export const groundAlpha = GROUND_CARDS ? noiseCut(4096, 448) : "";
let groundCards: THREE.Texture | null = null;
export function groundCardsTexture() {
  if (!groundCards) {
    groundCards = new THREE.TextureLoader().load(import.meta.env.BASE_URL + "real/crop/ground/cards.webp");
    groundCards.colorSpace = THREE.SRGBColorSpace;
    groundCards.anisotropy = 8;
  }
  return groundCards;
}

let realCards: THREE.Texture | null = null;

/** A tuft of ripe wheat drawn on a canvas: stalks, plump ears and fine awns, on transparency. */
export function wheatTexture() {
  if (CARD_CELLS > 1) {
    if (!realCards) {
      realCards = new THREE.TextureLoader().load(import.meta.env.BASE_URL + "real/crop/wheat/cards.webp");
      realCards.colorSpace = THREE.SRGBColorSpace;
      realCards.anisotropy = 8;
    }
    return realCards;
  }
  const W = 256, H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(5);
  for (let i = 0; i < 46; i++) {
    const x0 = W * (0.12 + r() * 0.76);
    const top = H * (0.03 + r() * 0.12);
    const lean = (r() - 0.5) * W * 0.18;
    const x1 = x0 + lean;
    const shade = 0.75 + r() * 0.35;
    const stalk = (l: number) => `rgb(${Math.round(196 * shade * l)},${Math.round(160 * shade * l)},${Math.round(92 * shade * l)})`;
    // stalk
    g.strokeStyle = stalk(0.85);
    g.lineWidth = 1.6 + r() * 0.8;
    g.beginPath();
    g.moveTo(x0, H);
    g.quadraticCurveTo(x0 + lean * 0.2, (H + top) / 2, x1, top + H * 0.09);
    g.stroke();
    // ear: stacked grains along a short spike
    const earLen = H * (0.075 + r() * 0.03);
    const tilt = Math.atan2(lean, H) * 2 + (r() - 0.5) * 0.25;
    g.save();
    g.translate(x1, top + H * 0.09);
    g.rotate(tilt);
    for (let k = 0; k < 9; k++) {
      const y = -(k / 9) * earLen;
      const w = 4.2 - k * 0.25;
      g.fillStyle = stalk(1.05 - k * 0.02);
      g.beginPath();
      g.ellipse(-w * 0.45, y, w * 0.55, 4.5, -0.35, 0, Math.PI * 2);
      g.ellipse(w * 0.45, y - 2, w * 0.55, 4.5, 0.35, 0, Math.PI * 2);
      g.fill();
    }
    // awns
    g.strokeStyle = stalk(1.1);
    g.lineWidth = 0.7;
    for (let k = 0; k < 7; k++) {
      const y = -(k / 7) * earLen;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo((r() - 0.5) * 14, y - 18 - r() * 16);
      g.stroke();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Two crossed cards, 1 m tall at scale 1, base at the origin. */
export function tuftGeometry() {
  const a = new THREE.PlaneGeometry(0.8, 1, 1, 3).translate(0, 0.5, 0);
  const b = a.clone().rotateY(Math.PI / 2);
  const g = new THREE.BufferGeometry();
  const merge = (name: string) => {
    const x = a.getAttribute(name), y = b.getAttribute(name);
    const arr = new Float32Array(x.array.length + y.array.length);
    arr.set(x.array as Float32Array);
    arr.set(y.array as Float32Array, x.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(arr, x.itemSize));
  };
  merge("position");
  merge("normal");
  merge("uv");
  const ia = a.getIndex()!.array, n = a.getAttribute("position").count;
  g.setIndex([...ia, ...Array.from(ia, (i) => i + n)]);
  return g;
}

/**
 * Wheat tufts that sway in the shared wind and vanish wherever the combine has cut
 * (shared by the field-edge band here and the cut-edge wall that follows the harvest).
 */
export function wheatMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: wheatTexture(), alphaTest: CARD_CELLS > 1 ? 0.01 : 0.4, side: THREE.DoubleSide, roughness: 0.75 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uHarvest = harvestUniform;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nvarying float vH;\n${windGLSL}\n${harvestGLSL}`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.6));")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vH = uv.y;
        vec3 ip = instanceMatrix[3].xyz;
        ${cardCell("ip.xz")}
        float gust = gustAt(ip.xz, uTime);
        float bend = vH * vH;
        transformed.x += (gust * 0.16 + 0.05) * bend;
        transformed.z += (gust * 0.10) * bend;
        transformed.y -= abs(gust) * 0.04 * bend;
        // cut: gone
        transformed *= 1.0 - harvestCutAt(ip.xz);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying float vH;")
      // stalks are shaded deeper down in the crop
      .replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb *= mix(${CARD_CELLS > 1 ? "0.36" : "0.6"}, 1.02, smoothstep(0.1, 0.9, vH));`)
      .replace("#include <alphatest_fragment>", `${cardAlpha}#include <alphatest_fragment>`)
      // both faces keep the near-upward normal (three.js would flip it on the back face, and a
      // crop seen against this low sun would turn black)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  return receiveMovingShadow(m);
}

/**
 * The standing crop's edge: instanced wheat tufts in a band along the track and the field
 * borders, so the crop stands up as a wall of stalks where the land changes.
 */
export function Wheat() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(tuftGeometry, []);
  const field = plots.find((p) => p.type === ground.wheat)!;

  const { count, matrices, colors } = useMemo(() => {
    const r = rng(9);
        const m: number[] = [];
    const c: number[] = [];
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const col = new THREE.Color();
    const clear = trackWidth / 2 + vergeWidth + 0.2;
    const step = 0.55;
    const xs = field.pts.map((p) => p[0]), zs = field.pts.map((p) => p[1]);
    for (let z = Math.min(...zs) - 1; z < Math.max(...zs) + 1; z += step)
      for (let x = Math.min(...xs) - 1; x < Math.max(...xs) + 1; x += step) {
        const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step;
        // only a band along the field's edges: that is where a crop shows as a wall of stalks;
        // inside the field, at this distance, the shaded surface reads better than any geometry
        const edge = distToTrack(px, pz);
        if (edge < clear) continue;
        const rim = Math.min(edge - clear, distToEdge(px, pz, field.pts));
        if (rim > 2.5 || r() < rim / 3.5) continue;
        if (!inPolygon(px, pz, field.pts)) continue;
        const h = 0.88 + r() * 0.22;
        e.set((r() - 0.5) * 0.12, r() * Math.PI, (r() - 0.5) * 0.12);
        q.setFromEuler(e);
        mx.compose(v.set(px, groundAt(px, pz) - 0.05, pz), q, s.set(1.25 + r() * 0.5, h * CARD_TALL, 1.25 + r() * 0.5));
        m.push(...mx.elements);
        col.setRGB(0.92 + r() * 0.16, 0.9 + r() * 0.14, 0.86 + r() * 0.14);
        c.push(col.r, col.g, col.b);
      }
    return { count: c.length / 3, matrices: new Float32Array(m), colors: new Float32Array(c) };
  }, [field]);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    mesh.instanceMatrix.array.set(matrices);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    mesh.computeBoundingSphere();
  }, [matrices, colors]);

  const material = useMemo(wheatMaterial, []);

  return <instancedMesh ref={ref} args={[geometry, material, count]} receiveShadow />;
}
