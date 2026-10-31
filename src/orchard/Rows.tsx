import { useMemo } from "react";
import * as THREE from "three";
import { rng } from "../land/Wheat";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { wind, windGLSL } from "../land/wind";
import { IN_ROW, runs, TREE_H, type Block } from "./layout";

// The rows from afar. About 4,400 trees are far too many to draw one by one, and on a trellis at
// 1.25 m they grow into a hedge anyway, so each row is two leaning leafy sides a few metres to a
// segment: thin spindle tops, a closed canopy lower down, bare trunks at the bottom, all painted into
// one tile. The low sun comes from behind them as seen from the hero, so the east faces get almost
// no direct light; real leaves glow with the light through them, and the shader adds that glow,
// strongest near the tops, which stand clear of the next row's shadow.

/** The tile: three trees along, the full height up. */
const TILE = IN_ROW * 3;
const TILE_H = TREE_H + 0.3;

function hedgeTexture() {
  const W = 512, H = 512;
  const col = document.createElement("canvas"), cov = document.createElement("canvas");
  col.width = cov.width = W;
  col.height = cov.height = H;
  const g = col.getContext("2d")!, a = cov.getContext("2d")!;
  g.fillStyle = "#2c4220";
  g.fillRect(0, 0, W, H);
  a.fillStyle = "#000";
  a.fillRect(0, 0, W, H);
  const r = rng(77);
  const pxU = W / TILE, pxV = H / TILE_H;
  const blob = (x: number, y: number, rx: number, ry: number, rot: number, style: string) => {
    for (const dx of [-W, 0, W]) {
      g.fillStyle = style;
      g.beginPath();
      g.ellipse(x + dx, y, rx, ry, rot, 0, Math.PI * 2);
      g.fill();
      a.fillStyle = "#fff";
      a.beginPath();
      a.ellipse(x + dx, y, rx, ry, rot, 0, Math.PI * 2);
      a.fill();
    }
  };
  // trunks
  for (let t = 0; t < 3; t++) {
    const x = (t + 0.5) * IN_ROW * pxU;
    blob(x, H - 0.25 * pxV, 0.07 * pxU, 0.32 * pxV, 0, "#4a3d30");
  }
  // leaves: each tree a full, blunt crown on its trellis, side branches closing up with the neighbour's low
  // down: first the dark shaded clumps deep in the canopy, then the sunlit sprays over them
  const envelope = (h: number) => {
    const k = (h - 0.5) / (TREE_H - 0.5);
    return 0.68 * (1 - 0.42 * k) * Math.sqrt(Math.max(0, 1 - Math.pow(k, 5)));
  };
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < (pass ? 2300 : 700); i++) {
      const t = Math.floor(r() * 3);
      const h = 0.5 + Math.pow(r(), 1.05) * (TREE_H - 0.5);
      const off = (r() - 0.5) * 2 * envelope(h);
      const x = ((t + 0.5) * IN_ROW + off) * pxU, y = H - h * pxV;
      const s = pass ? 3.2 + r() * 3.6 : 9 + r() * 7;
      const light = pass ? 19 + r() * 15 + (h / TREE_H) * 7 : 11 + r() * 6;
      blob(x, y, s * 1.45, s * 0.85, r() * 3.14, `hsl(${84 + r() * 22},${pass ? 28 + r() * 16 : 30}%,${light}%)`);
    }
  // fruit still sizing: pale green with a little blush, too small to matter except up close
  for (let i = 0; i < 90; i++) {
    const t = Math.floor(r() * 3), h = 0.8 + r() * 1.7;
    const x = ((t + 0.5) * IN_ROW + (r() - 0.5) * 0.9 * (1 - h / TREE_H)) * pxU, y = H - h * pxV;
    g.fillStyle = r() < 0.25 ? "hsl(14,52%,45%)" : `hsl(${66 + r() * 12},52%,${50 + r() * 10}%)`;
    g.beginPath();
    g.arc(x, y, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // colour and coverage kept apart, so the mip levels don't darken toward the (black) empty parts
  const c = g.getImageData(0, 0, W, H).data, m = a.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4, d = ((H - 1 - y) * W + x) * 4;
      data[d] = c[s];
      data[d + 1] = c[s + 1];
      data[d + 2] = c[s + 2];
      data[d + 3] = m[s];
    }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Where the close-up trees stand in for the hedges: (x, z, radius), radius 0 when there are none. */
export const hedgeHole = { value: new THREE.Vector3(0, 0, 0) };

/** Kaolin on the open main blocks (a sunburn protectant): a pale film over the leaves. Not on fruit about to be picked. */
export const KAOLIN: Record<Block, number> = { main: 1, front: 1, net: 0, golab: 0, s1: 0, s2: 1, s3: 0 };
export const KAOLIN_GLSL = /* glsl */ `vec3 orKaolin(vec3 c, float k) { return mix(c, vec3(0.42, 0.47, 0.42) * (0.5 + 2.4 * dot(c, vec3(0.33))), k * 0.2); }`;

const BLOCK_TINT: Record<Block, [number, number, number]> = {
  main: [1, 1, 1],
  front: [1.02, 1, 0.96],
  net: [0.94, 1, 0.98],
  golab: [1.04, 1.02, 0.86],
  s1: [0.97, 1, 0.97],
  s2: [1.01, 1.01, 0.95],
  s3: [0.95, 1, 1],
};

/** Every row as two leaning sides, each segment a little different in height and width. */
function hedgeGeometry() {
  const r = rng(58);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], dust: number[] = [];
  const SEG = 2.5, LOW = 0.66, TOP = 0.34;
  const CROSS = 7.5;
  let kaolin = 0;
  const vert = (x: number, y: number, z: number, nx: number, u: number, v: number, c: number[], k: number) => {
    pos.push(x, y, z);
    nor.push(nx, 0.88, 0);
    uv.push(u, v);
    col.push(c[0] * k, c[1] * k, c[2] * k);
    dust.push(kaolin);
  };
  for (const run of runs) {
    const len = run.z1 - run.z0, n = Math.max(1, Math.round(len / SEG));
    const tint = BLOCK_TINT[run.block];
    kaolin = KAOLIN[run.block];
    const off = r();
    const tops: number[] = [], widths: number[] = [], lean: number[] = [];
    for (let i = 0; i <= n; i++) {
      tops.push(0.9 + r() * 0.14);
      widths.push(0.82 + r() * 0.36);
      lean.push((r() - 0.5) * 0.14);
    }
    for (let i = 0; i < n; i++) {
      const za = run.z0 + (len * i) / n, zb = run.z0 + (len * (i + 1)) / n;
      const ua = za / TILE + off, ub = zb / TILE + off;
      const ga = groundAt(run.x, za) - 0.04, gb = groundAt(run.x, zb) - 0.04;
      const shade = 0.86 + r() * 0.26;
      for (const s of [-1, 1]) {
        const c0 = [run.x + s * LOW * widths[i], ga, za], c1 = [run.x + s * LOW * widths[i + 1], gb, zb];
        const c2 = [run.x + lean[i + 1] + s * TOP, gb + TILE_H * tops[i + 1], zb], c3 = [run.x + lean[i] + s * TOP, ga + TILE_H * tops[i], za];
        // the bottom is shaded by the canopy over it and the rows beside it
        const at = (p: number[], u: number, v: number, k: number) => vert(p[0], p[1], p[2], s * 0.48, u, v, tint, k * shade);
        at(c0, ua, 0, 0.62);
        at(c1, ub, 0, 0.62);
        at(c2, ub, 1, 1.08);
        at(c0, ua, 0, 0.62);
        at(c2, ub, 1, 1.08);
        at(c3, ua, 1, 1.08);
      }
      // a tree's width across the row, every few trees and at both ends: seen along the row, or
      // nearly so (as from the hero), it stays a row of trees rather than a thin sheet
      const every = Math.round(CROSS / SEG);
      if (i % every === 0 || i === n - 1) {
        const z = i === n - 1 ? zb : za, gy = i === n - 1 ? gb : ga, h = TILE_H * tops[i === n - 1 ? i + 1 : i];
        const u0 = Math.floor(r() * 3) / 3, u1 = u0 + 1 / 3;
        const k = shade;
        const at = (x: number, y: number, u: number, v: number, c: number) => vert(x, y, z, 0, u, v, tint, c * k);
        at(run.x - IN_ROW / 2, gy, u0, 0, 0.62);
        at(run.x + IN_ROW / 2, gy, u1, 0, 0.62);
        at(run.x + IN_ROW / 2, gy + h, u1, 1, 1.08);
        at(run.x - IN_ROW / 2, gy, u0, 0, 0.62);
        at(run.x + IN_ROW / 2, gy + h, u1, 1, 1.08);
        at(run.x - IN_ROW / 2, gy + h, u0, 1, 1.08);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aDust", new THREE.Float32BufferAttribute(dust, 1));
  return g;
}

function hedgeMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: hedgeTexture(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uOrSun = { value: sunDirection() };
    sh.uniforms.uOrHole = hedgeHole;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nattribute float aDust;\nvarying float vOrH;\nvarying float vOrDust;\nvarying vec2 vOrXZ;\n${windGLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vOrH = uv.y;
        vOrDust = aDust;
        vOrXZ = position.xz;
        transformed.x += gustAt(position.xz, uTime) * uv.y * uv.y * 0.07;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uOrSun;\nuniform vec3 uOrHole;\nvarying float vOrH;\nvarying float vOrDust;\nvarying vec2 vOrXZ;\n${KAOLIN_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      if (uOrHole.z > 0.0 && distance(vOrXZ, uOrHole.xy) < uOrHole.z) discard;
      diffuseColor.rgb = orKaolin(diffuseColor.rgb, vOrDust);`)
      // lit the same from both sides, as with all thin leaves
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;"))
      // a leaf canopy has no mirror-like sheen: without this, sun behind the row whitens whole faces at a shallow angle
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0);\nmaterial.specularColorBlended = vec3(0.0);\nmaterial.specularF90 = 0.0;")
      .replace(
        "#include <opaque_fragment>",
        `{
          float orBack = pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uOrSun, 0.0)).xyz)), 0.0), 3.0);
          // a warm rim on what the sun reaches, a little glow through the rest
          outgoingLight += diffuseColor.rgb * vec3(1.05, 0.72, 0.26) * orBack * (0.1 + 0.85 * smoothstep(0.5, 0.97, vOrH));
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "orchard-hedge";
  return m;
}

export function Rows() {
  const geometry = useMemo(hedgeGeometry, []);
  const material = useMemo(hedgeMaterial, []);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
}
