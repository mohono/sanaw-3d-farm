import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { fieldB, maizeRadius, onMaize, pivot, towerRadii } from "./layout";
import { groundAt } from "../land/terrain";
import { rng, tuftGeometry } from "../land/Wheat";
import { tex } from "../land/textures";
import { wind, windGLSL } from "../land/wind";
import { refreshShadows } from "../perf";
import { pivotUniform } from "./pivotSim";
import { pivotRadius } from "./layout";

// Field B's maize under the pivot, in mid-July: about 2.3 m tall, tasselling. A crop this tall
// can't be a painted ground: its closed canopy is a raised surface at leaf-top height, and
// where the crop ends (the circle's edge, the pivot's three wheel-rut lanes, the pivot pad)
// instanced plants stand as walls, so the canopy reads with its true depth.

/** Canopy top above the ground. */
export const CANOPY = 2.15;
const f = (n: number) => n.toFixed(3);

/** GLSL: distance (m) from world (x, z) to the nearest wheel-rut ring, and to the pivot centre. */
export const maizeGLSL = /* glsl */ `
const vec2 PV_C = vec2(${f(pivot.x)}, ${f(pivot.z)});
float rutDist(vec2 p) {
  float d = length(p - PV_C);
  return min(min(abs(d - ${f(towerRadii[0])}), abs(d - ${f(towerRadii[1])})), abs(d - ${f(towerRadii[2])}));
}`;

/** Distance from (x, z) to the edge of the maize (the watered circle clipped by the square). */
function edgeDist(x: number, z: number) {
  const d = Math.hypot(x - pivot.x, z - pivot.z);
  return Math.min(maizeRadius - d, x - fieldB.x0, fieldB.x1 - x, z - fieldB.z0, fieldB.z1 - z);
}
const rutDist = (x: number, z: number) => {
  const d = Math.hypot(x - pivot.x, z - pivot.z);
  return Math.min(...towerRadii.map((r) => Math.abs(d - r)));
};

/** One maize plant on a canvas: stalk, arching strap leaves, an ear in its husk, the tassel on top. */
export function maizeTexture() {
  const W = 256, H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(71);
  const cx = W / 2;
  // two or three plants side by side in the row, so a card reads as a stand, not a single stem
  for (const [ox, sc] of [[-40, 0.92], [36, 0.97], [0, 1]] as const) {
    const top = H * (0.1 + (1 - sc) * 0.6);
    const x0 = cx + ox;
    g.strokeStyle = "#6a8a34";
    g.lineWidth = 7 * sc;
    g.beginPath();
    g.moveTo(x0, H);
    g.lineTo(x0 + (r() - 0.5) * 6, top + H * 0.06);
    g.stroke();
    // leaves: alternate sides, arching out and drooping; the lowest ones drying
    for (let i = 0; i < 11; i++) {
      const y = H - (H - top) * (0.1 + i * 0.075);
      const side = i % 2 ? 1 : -1;
      const len = W * (0.34 + r() * 0.16) * (1 - i * 0.025) * sc;
      const lift = H * (0.06 + r() * 0.06);
      const dry = i < 2 && r() < 0.7;
      const l = 0.75 + r() * 0.35;
      const col = dry ? `rgb(${Math.round(150 * l)},${Math.round(140 * l)},${Math.round(80 * l)})` : `rgb(${Math.round(70 * l)},${Math.round(118 * l)},${Math.round(40 * l)})`;
      const ex = x0 + side * len, ey = y - lift * 0.2 + len * 0.35;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x0, y + 4);
      g.quadraticCurveTo(x0 + side * len * 0.45, y - lift - 6, ex, ey);
      g.quadraticCurveTo(x0 + side * len * 0.45, y - lift + 9, x0, y - 5);
      g.fill();
      g.strokeStyle = dry ? "rgba(200,190,140,0.5)" : "rgba(170,200,120,0.45)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0, y);
      g.quadraticCurveTo(x0 + side * len * 0.45, y - lift + 1, ex, ey);
      g.stroke();
    }
    // the ear, in its husk, held against the stalk
    const ey = H - (H - top) * 0.42;
    g.save();
    g.translate(x0 + 5, ey);
    g.rotate(0.35);
    g.fillStyle = "#8aa752";
    g.beginPath();
    g.ellipse(0, -22, 8 * sc, 26 * sc, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c9b36a"; // silks
    g.fillRect(-2, -52 * sc, 4, 8);
    g.restore();
    // the tassel
    g.strokeStyle = "#c7b277";
    g.lineWidth = 2;
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k - 3) * 0.22 + (r() - 0.5) * 0.1;
      const len = 30 + r() * 22;
      g.beginPath();
      g.moveTo(x0, top + H * 0.06);
      g.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5, top + H * 0.06 + Math.sin(a) * len * 0.7, x0 + Math.cos(a) * len, top + H * 0.06 + Math.sin(a) * len + 12);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Metres covered by one repeat of the canopy texture: ten rows 0.76 m apart. */
const TILE = 7.6;

/**
 * The closed canopy seen from above, tileable: rows along the texture's v (world z), each a
 * line of plants whose strap leaves radiate and overlap the next row, with tassels at the
 * centres and the shaded gaps between rows showing through.
 */
function canopyTexture() {
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(83);
  const m = S / TILE; // pixels per metre
  g.fillStyle = "#1f2c12";
  g.fillRect(0, 0, S, S);
  // draw an element and its wrapped copies, so the tile repeats without seams
  const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -160 && x + dx < S + 160 && y + dy > -160 && y + dy < S + 160) draw(x + dx, y + dy);
  };
  const plants: [number, number][] = [];
  for (let row = 0; row < 10; row++)
    for (let y = r() * 20; y < S; y += 0.2 * m * (0.8 + r() * 0.5)) plants.push([(row + 0.5) * 0.76 * m + (r() - 0.5) * 6, y]);
  // leaves first (several layers, lower ones darker), then the tassels on top
  for (let layer = 0; layer < 3; layer++)
    for (const [px, py] of plants)
      for (let k = 0; k < 3; k++) {
        // leaves stand mostly across the row, as maize sets them
        const a = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 1.6;
        const len = (0.38 + r() * 0.3) * m, w = (0.045 + r() * 0.03) * m;
        const l = 0.55 + layer * 0.2 + r() * 0.3;
        const hue = 88 + r() * 16, sat = 42 + r() * 18;
        wrap(px, py, (x, y) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          const grd = g.createLinearGradient(0, 0, len, 0);
          grd.addColorStop(0, `hsl(${hue},${sat}%,${18 * l}%)`);
          grd.addColorStop(0.6, `hsl(${hue},${sat}%,${30 * l}%)`);
          grd.addColorStop(1, `hsl(${hue - 6},${sat - 8}%,${36 * l}%)`);
          g.fillStyle = grd;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(len * 0.5, -w, len, (r() - 0.5) * w);
          g.quadraticCurveTo(len * 0.5, w, 0, 0);
          g.fill();
          // the pale midrib catches the light
          g.strokeStyle = `hsla(${hue},30%,${55 * l}%,0.35)`;
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(len * 0.9, 0);
          g.stroke();
          g.restore();
        });
      }
  for (const [px, py] of plants)
    wrap(px, py, (x, y) => {
      g.strokeStyle = `hsl(${42 + r() * 10},${35 + r() * 15}%,${52 + r() * 14}%)`;
      g.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        const a = r() * Math.PI * 2, len = (0.08 + r() * 0.1) * m;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        g.stroke();
      }
    });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Instanced maize stands with wind sway (two crossed cards each, 1 m tall at scale 1). */
function plantMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.7 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nvarying float vH;\n${windGLSL}`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.5));")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vH = uv.y;
        vec3 ip = instanceMatrix[3].xyz;
        float gust = gustAt(ip.xz, uTime);
        transformed.x += (gust * 0.06 + 0.015) * vH * vH;
        transformed.z += gust * 0.04 * vH * vH;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vH;")
      // deep inside the stand it is dark; the tops catch the sun
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.15, smoothstep(0.0, 0.85, vH));");
  };
  return m;
}

/** Where the walls of plants stand: the crop's edge, both sides of each rut lane, round the pivot pad. */
function wallSpots() {
  const r = rng(91);
  const out: number[] = [];
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const step = 0.7;
  for (let z = fieldB.z0; z < fieldB.z1; z += step)
    for (let x = fieldB.x0; x < fieldB.x1; x += step) {
      const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step;
      if (!onMaize(px, pz)) continue;
      const e = edgeDist(px, pz), rut = rutDist(px, pz), pad = Math.hypot(px - pivot.x, pz - pivot.z) - 5;
      const wall = e < 1.6 || (rut > 0.55 && rut < 1.3) || pad < 1.4;
      if (!wall || rut < 0.55) continue;
      const h = 2.15 + r() * 0.4;
      q.setFromAxisAngle(v.set(0, 1, 0), r() * Math.PI);
      mx.compose(v.set(px, groundAt(px, pz) - 0.05, pz), q, s.set(1.1 + r() * 0.3, h, 1.1 + r() * 0.3));
      out.push(...mx.elements);
    }
  return new Float32Array(out);
}

/** The canopy: a ground-following sheet at leaf-top height, cut away at the crop's edge, the rut lanes and the pivot pad. */
function canopyGeometry() {
  const res = 3;
  const w = fieldB.x1 - fieldB.x0, d = fieldB.z1 - fieldB.z0;
  const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / res), Math.ceil(d / res)).rotateX(-Math.PI / 2).translate((fieldB.x0 + fieldB.x1) / 2, 0, (fieldB.z0 + fieldB.z1) / 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)) + CANOPY);
  g.computeVertexNormals();
  return g;
}

function canopyMaterial() {
  // matt: a leaf canopy scatters the low sun instead of mirroring it
  const m = new THREE.MeshStandardMaterial({ map: canopyTexture(), color: "#ffffff", roughness: 0.9, envMapIntensity: 0.7 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uStraw = { value: tex("withered_grass", "diff") };
    sh.uniforms.uPivot = pivotUniform;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform sampler2D uStraw;
        uniform vec2 uPivot;
        varying vec3 vW;
        float vWet;
        ${windGLSL}
        ${maizeGLSL}
        const vec4 FB = vec4(${f(fieldB.x0)}, ${f(fieldB.z0)}, ${f(fieldB.x1)}, ${f(fieldB.z1)});`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 p = vW.xz;
        float rd = length(p - PV_C);
        float edge = min(min(${f(maizeRadius)} - rd, min(p.x - FB.x, FB.z - p.x)), min(p.y - FB.y, FB.w - p.y));
        // the walls of plants carry the edges; the sheet stops just inside them
        if (edge < 0.9 || rutDist(p) < 0.85 || rd < 6.2) discard;
        // the leaves and tassels themselves (texture rows run along z)
        vec3 c = texture2D(map, vec2(p.x, -p.y) / ${f(TILE)}).rgb * 1.25;
        // a lusher patch here, a hungrier or drier one there, at the scale of soil and watering differences
        float macro = texture2D(uStraw, p * 0.011).r * 0.6 + texture2D(uStraw, p * 0.0031 + 0.3).g * 0.4;
        c *= 0.82 + 0.36 * macro;
        c = mix(c, c * vec3(1.18, 1.06, 0.72), smoothstep(0.5, 0.78, texture2D(uStraw, p * 0.0047).g) * 0.6);
        c = mix(c, c * vec3(0.86, 1.04, 0.95), smoothstep(0.55, 0.8, texture2D(uStraw, p * 0.0023 + 0.6).r) * 0.5);
        // gusts roll across the tops and turn the paler undersides of the leaves up
        c *= 1.0 + gustAt(p, uTime) * 0.09;
        // just behind the pivot's arm the leaves are wet: darker, and glossy in the low sun
        float ang = atan(p.y - PV_C.y, p.x - PV_C.x);
        float behind = mod(uPivot.x - ang + 3.14159265, 6.2831853) - 3.14159265;
        vWet = (rd < ${f(pivotRadius + 1)} ? 1.0 : 0.0) * smoothstep(-0.004, 0.003, behind) * (1.0 - smoothstep(0.015, 0.09, behind));
        c *= 1.0 - 0.32 * vWet;
        diffuseColor.rgb *= c;`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, vWet);");
  };
  return m;
}

export function Maize() {
  const map = useMemo(maizeTexture, []);
  const walls = useMemo(wallSpots, []);
  const count = walls.length / 16;
  const plantGeo = useMemo(tuftGeometry, []);
  const plantMat = useMemo(() => plantMaterial(map), [map]);
  const plantDepth = useMemo(() => new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), [map]);
  const canopy = useMemo(canopyGeometry, []);
  const canopyMat = useMemo(canopyMaterial, []);
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    mesh.instanceMatrix.array.set(walls);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    refreshShadows();
  }, [walls]);

  return (
    <group>
      <mesh geometry={canopy} material={canopyMat} receiveShadow />
      <instancedMesh ref={ref} args={[plantGeo, plantMat, count]} customDepthMaterial={plantDepth} castShadow receiveShadow />
    </group>
  );
}
