import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bar, plain, tube, V } from "../kit/geo";
import { rng } from "../land/Wheat";
import { gh, ghTime } from "./climate";
import { Bars, Far, hash2, Near, tubeGeo, useLocalCamera } from "../kit/scene";
import { CROP_DETAIL, gutterY, house, partitionX, rowSpacing, rows, rowZ, wireY } from "./layout";

// The crop, high-wire on hanging gutters: tomato in the west compartment, cucumber in the east.
// Each row: a galvanised gutter hung from the trusses, white-wrapped cocopeat slabs on it, a drip
// line with a stake to every plant, the plants twined up to a crop wire at 4.2 m, and a pair of
// heating pipes on the floor between rows that are also the trolleys' rails.
// There are 96 rows of about 57 m, far too many plants to draw one by one. From afar each row is
// a long textured hedge, a few hundred triangles; only within R of the camera do the full plants
// appear, in a patch rebuilt as the camera moves (and the hedges cut a hole for it).

const Y = house.y;
const R = 19;
const FRUIT_R = 10;
const PLANT_STEP = 0.5;
const MAX_PLANTS = 1700;

const near = { value: new THREE.Vector3(0, 0, 0) };

type Kind = "tomato" | "cucumber";

/** A tile of foliage for the far hedges (2 m along, the canopy's height up it). */
function hedgeTexture(kind: Kind) {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(kind === "tomato" ? 31 : 47);
  const hue = kind === "tomato" ? 104 : 92, sat = kind === "tomato" ? 42 : 50, light = kind === "tomato" ? 27 : 33;
  const n = kind === "tomato" ? 300 : 170, size = kind === "tomato" ? 26 : 44;
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, a = r() * 6.3, s = size * (0.6 + r() * 0.7);
    g.fillStyle = `hsl(${hue + r() * 14 - 7},${sat + r() * 10}%,${light + r() * 12 - 3 + (1 - y / S) * 7}%)`;
    for (const dx of [-S, 0, S]) {
      g.beginPath();
      g.ellipse(x + dx, y, s, s * 0.62, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  // fruit hangs in the lower half: red trusses, or dark cucumbers and yellow flowers
  for (let i = 0; i < (kind === "tomato" ? 46 : 38); i++) {
    const x = r() * S, y = S * (0.5 + r() * 0.42);
    if (kind === "tomato") {
      const ripe = r();
      g.fillStyle = ripe > 0.45 ? `hsl(${6 + r() * 8},78%,44%)` : ripe > 0.2 ? "hsl(28,76%,50%)" : "hsl(78,48%,42%)";
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(x + (k % 2) * 9, y + k * 7, 6.5, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.strokeStyle = "hsl(110,44%,19%)";
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 3, y + 36);
      g.stroke();
      if (i % 3 === 0) {
        g.fillStyle = "hsl(52,88%,56%)";
        g.beginPath();
        g.arc(x + 12, y - 8, 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // gaps at the top and thin out at the bottom, so the hedge has an outline
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 100; i++) {
    const x = r() * S, y = r() < 0.5 ? r() * S * 0.1 : S - r() * S * 0.14;
    g.beginPath();
    g.arc(x, y, 6 + r() * 16, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** One close-up leaf: a tomato's compound leaf or a cucumber's broad one, on transparency. */
function leafTexture(kind: Kind) {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(kind === "tomato" ? 8 : 9);
  if (kind === "tomato") {
    // a compound leaf: leaflets in pairs with small ones between, each with a toothed edge
    for (let j = 0; j < 6; j++)
      for (const side of [-1, 1]) {
        g.save();
        g.translate(S / 2, S * 0.92 - j * 16);
        g.rotate(side * (1.05 - j * 0.08));
        g.fillStyle = `hsl(${100 + r() * 12},44%,${25 + r() * 11}%)`;
        const L = (j % 2 ? 11 : 21) - j, W = (j % 2 ? 4 : 8) - j * 0.4;
        g.beginPath();
        for (let k = 0; k <= 16; k++) {
          const a = (k / 16) * Math.PI * 2, tooth = 1 + 0.18 * Math.sin(a * 9);
          g[k ? "lineTo" : "moveTo"](Math.sin(a) * W * tooth, -L - Math.cos(a) * L * tooth);
        }
        g.fill();
        g.restore();
      }
    g.fillStyle = "hsl(104,48%,30%)";
    g.beginPath();
    g.ellipse(S / 2, 16, 8, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "hsl(90,40%,40%)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(S / 2, S);
    g.lineTo(S / 2, 16);
    g.stroke();
  } else {
    g.fillStyle = "hsl(94,50%,33%)";
    g.beginPath();
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2, rad = 50 + Math.cos(a * 5) * 9;
      g[k ? "lineTo" : "moveTo"](S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad);
    }
    g.fill();
    g.strokeStyle = "hsl(90,38%,48%)";
    g.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.72;
      g.beginPath();
      g.moveTo(S / 2, S * 0.72);
      g.lineTo(S / 2 + Math.cos(a) * 52, S * 0.72 + Math.sin(a) * 62);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The gentle stir of the circulation fans on the foliage, and the hole for the close-up patch. */
function foliage(m: THREE.MeshStandardMaterial, name: string, instanced: boolean, hole: boolean) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGhT = ghTime;
    sh.uniforms.uGhNear = near;
    const world = instanced ? "(instanceMatrix * vec4(position, 1.0)).xyz" : "position";
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uGhT;\nvarying vec2 vGhXZ;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec3 w = ${world};
          vGhXZ = w.xz;
          float k = smoothstep(1.2, 4.0, w.y);
          transformed.x += sin(uGhT * 1.15 + w.z * 0.9 + w.x * 2.1) * 0.035 * k;
          transformed.z += sin(uGhT * 0.8 + w.x * 1.3) * 0.02 * k;
        }`,
      );
    // lit the same from both sides: a leaf's underside glows with the light through it, it doesn't go black
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;"))
      .replace("#include <common>", "#include <common>\nuniform vec3 uGhNear;\nvarying vec2 vGhXZ;").replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      ${hole ? "if (uGhNear.z > 0.0 && distance(vGhXZ, uGhNear.xy) < uGhNear.z) discard;" : ""}`,
    );
  };
  m.customProgramCacheKey = () => `gh-foliage-${name}`;
  return m;
}

/** A row as a long hedge: two leaning sides and a top, a few metres to a segment, each a little different. */
function hedgeGeometry(kind: Kind) {
  const r = rng(kind === "tomato" ? 5 : 6);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const low = gutterY + 0.3;
  const push = (ps: number[][], n: number[], uvs: number[][], cs: number[]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...ps[k]);
      nor.push(...n);
      uv.push(...uvs[k]);
      col.push(cs[k], cs[k], cs[k]);
    }
  };
  for (const row of rows) {
    if ((kind === "tomato") !== (row.comp === 0)) continue;
    const len = rowZ.z1 - rowZ.z0, segs = Math.round(len / 4);
    const top: number[] = [];
    for (let i = 0; i <= segs; i++) top.push(3.55 + r() * 0.5);
    const off = r() * 2;
    for (let i = 0; i < segs; i++) {
      const za = rowZ.z0 + (len * i) / segs, zb = rowZ.z0 + (len * (i + 1)) / segs;
      const ya = top[i] + Y, yb = top[i + 1] + Y, yl = low + Y;
      const shade = 0.82 + r() * 0.3;
      const hl = 0.3, ht = 0.46;
      for (const s of [-1, 1]) {
        const x = row.x;
        const ps = s > 0 ? [[x + hl, yl, za], [x + hl, yl, zb], [x + ht, yb, zb], [x + ht, ya, za]] : [[x - hl, yl, zb], [x - hl, yl, za], [x - ht, ya, za], [x - ht, yb, zb]];
        const u0 = za / 2 + off, u1 = zb / 2 + off;
        const us = s > 0 ? [[u0, 0], [u1, 0], [u1, 1], [u0, 1]] : [[u1, 0], [u0, 0], [u0, 1], [u1, 1]];
        push(ps, [s * 0.3, 0.95, 0], us, [shade * 0.62, shade * 0.62, shade * 1.08, shade * 1.08]);
      }
      // the top: leaves seen from above
      push([[row.x - 0.46, yb, zb], [row.x + 0.46, yb, zb], [row.x + 0.46, ya, za], [row.x - 0.46, ya, za]], [0, 1, 0], [[0, zb / 2], [0.46, zb / 2], [0.46, za / 2], [0, za / 2]], [shade * 1.15, shade * 1.15, shade * 1.15, shade * 1.15]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** One close-up plant, from the gutter to the wire: a stem and leaf cards round it (origin at the slab). */
function plantGeometry(kind: Kind) {
  const r = rng(kind === "tomato" ? 42 : 43);
  const parts: THREE.BufferGeometry[] = [];
  const H = wireY - gutterY - 0.2;
  parts.push(plain(tube(V(0, 0, 0), V(0.05, H, 0.03), 0.012, 4, 0.008)));
  const n = kind === "tomato" ? 18 : 14;
  for (let i = 0; i < n; i++) {
    const y = 0.4 + (i / n) * (H - 0.35), a = i * 2.4 + r() * 0.5, size = (kind === "tomato" ? 0.5 - (i / n) * 0.16 : 0.4 - (i / n) * 0.08) * (0.85 + r() * 0.3);
    const q = new THREE.PlaneGeometry(size, size);
    q.translate(0, size * 0.48, 0);
    q.rotateX(0.75 + r() * 0.6);
    q.rotateY(a);
    q.translate(0, y, 0);
    // mostly upward normals: the canopy reads as one soft mass, not as cards each catching the low sun
    const g = plain(q), nor = g.getAttribute("normal"), v = new THREE.Vector3();
    for (let k = 0; k < nor.count; k++) {
      v.set(nor.getX(k) * 0.12, nor.getY(k) * 0.12 + 1, nor.getZ(k) * 0.12).normalize();
      nor.setXYZ(k, v.x, v.y, v.z);
    }
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function trussGeometry(kind: Kind) {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === "tomato") for (let k = 0; k < 5; k++) parts.push(plain(new THREE.IcosahedronGeometry(0.036 - k * 0.002, 0).translate(k % 2 ? 0.05 : -0.02, -k * 0.055, (k % 3) * 0.03)));
  else for (let k = 0; k < 2; k++) parts.push(plain(tube(V(k * 0.14, 0, 0), V(k * 0.14 + 0.02, -0.3, 0.02), 0.024, 6)));
  return mergeGeometries(parts);
}

/** The heating pipes and gutters that stay drawn at any distance: thin pale lines down the white floor. */
function farMembers() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  const steel = new THREE.Color("#aab0b2"), paint = new THREE.Color("#d9dad4");
  for (const row of rows) {
    list.push(bar(V(row.x, Y + gutterY, rowZ.z0), V(row.x, Y + gutterY, rowZ.z1), 0.24, 0.1));
    colors.push(steel);
    const path = row.x + rowSpacing / 2;
    if (path < house.x1 - 0.5)
      for (const s of [-0.23, 0.23]) {
        list.push(bar(V(path + s, Y + 0.14, rowZ.z0 - 0.4), V(path + s, Y + 0.14, rowZ.z1 + 0.3), 0.055));
        colors.push(paint);
      }
  }
  return { list, colors };
}

/** What only shows close to: the crop wire and the black drip line of every row, the CO2 lay-flat between rows. */
function nearMembers() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  const wire = new THREE.Color("#b7bcbf"), drip = new THREE.Color("#141516"), co2 = new THREE.Color("#e9ebe4");
  rows.forEach((row, i) => {
    list.push(bar(V(row.x, Y + wireY, rowZ.z0), V(row.x, Y + wireY, rowZ.z1), 0.008));
    colors.push(wire);
    list.push(bar(V(row.x + 0.08, Y + gutterY + 0.13, rowZ.z0), V(row.x + 0.08, Y + gutterY + 0.13, rowZ.z1), 0.018));
    colors.push(drip);
    if (i % 2 === 0) {
      list.push(bar(V(row.x + rowSpacing / 2, Y + 0.09, rowZ.z0), V(row.x + rowSpacing / 2, Y + 0.09, rowZ.z1), 0.06, 0.03));
      colors.push(co2);
    }
  });
  return { list, colors };
}

const droplet = new THREE.TetrahedronGeometry(0.006);

/** Water beading off each stake into the slab, only in the valve zone running now. */
function dropletMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: "#d8f0ff" });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGhT = ghTime;
    sh.uniforms.uGhZone = { value: gh.zoneRange };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uGhT;\nuniform vec2 uGhZone;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        vec4 at = instanceMatrix[3];
        float running = step(uGhZone.x, at.x) * step(at.x, uGhZone.y);
        float k = fract(uGhT * 0.8 + fract(at.x * 7.31 + at.z * 3.17));
        transformed = transformed * running * (0.4 + 0.6 * k);
        transformed.y -= k * 0.1;
      }`,
    );
  };
  m.customProgramCacheKey = () => "gh-droplet";
  return m;
}

const cTmp = new THREE.Color();
const white = new THREE.Color("#f0efe8"), twine = new THREE.Color("#d9d3c0"), stake = new THREE.Color("#1a1b1c"), rod = new THREE.Color("#aeb3b6");

/** The close-up patch: full plants, fruit, twine, slabs, stakes and drips round the camera. */
function Patch() {
  const localCamera = useLocalCamera();
  const mats = useMemo(() => {
    const leaf = (k: Kind) => foliage(new THREE.MeshStandardMaterial({ map: leafTexture(k), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.82 }), `leaf-${k}`, true, false);
    return {
      tomato: leaf("tomato"),
      cucumber: leaf("cucumber"),
      fruit: new THREE.MeshStandardMaterial({ roughness: 0.32 }),
      thin: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      slab: new THREE.MeshStandardMaterial({ color: "#f0efe8", roughness: 0.55 }),
      drop: dropletMaterial(),
    };
  }, []);
  const geos = useMemo(
    () => ({
      tomato: plantGeometry("tomato"),
      cucumber: plantGeometry("cucumber"),
      truss: trussGeometry("tomato"),
      cuke: trussGeometry("cucumber"),
      slab: new THREE.BoxGeometry(1, 0.1, 0.2),
    }),
    [],
  );
  const refs = {
    tomato: useRef<THREE.InstancedMesh>(null),
    cucumber: useRef<THREE.InstancedMesh>(null),
    truss: useRef<THREE.InstancedMesh>(null),
    cuke: useRef<THREE.InstancedMesh>(null),
    slab: useRef<THREE.InstancedMesh>(null),
    thin: useRef<THREE.InstancedMesh>(null),
    drop: useRef<THREE.InstancedMesh>(null),
  };
  const last = useRef(new THREE.Vector2(1e9, 1e9));
  const o = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    for (const r of Object.values(refs)) {
      if (r.current) {
        r.current.count = 0;
        r.current.frustumCulled = false;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const p = localCamera();
    const inside = p.y < 40 && p.x > house.x0 - R && p.x < house.x1 + R && p.z > house.z0 - R && p.z < house.z1 + R;
    // (one hole for all the blocks' hedges, in block coordinates: only the block the camera is at may set or clear it)
    if (inside) {
      near.value.set(p.x, p.z, R - 0.6);
      holeOwner = last;
    } else if (holeOwner === last) {
      near.value.z = 0;
      holeOwner = null;
    }
    if (!inside) {
      for (const r of Object.values(refs)) if (r.current) r.current.count = 0;
      last.current.set(1e9, 1e9);
      return;
    }
    // (an empty patch always refills: nothing has been drawn yet, however little the camera moved)
    const empty = Object.values(refs).every((r) => !r.current || r.current.count === 0);
    if (!empty && last.current.distanceTo(new THREE.Vector2(p.x, p.z)) < 3) return;
    last.current.set(p.x, p.z);
    const n = { tomato: 0, cucumber: 0, truss: 0, cuke: 0, slab: 0, thin: 0, drop: 0 };
    const m = refs.tomato.current;
    if (!m) return;
    rows.forEach((row, ri) => {
      if (Math.abs(row.x - p.x) > R) return;
      const kind: Kind = row.comp === 0 ? "tomato" : "cucumber";
      const steps = Math.floor((rowZ.z1 - rowZ.z0) / PLANT_STEP);
      for (let i = 0; i <= steps; i++) {
        const z = rowZ.z0 + i * PLANT_STEP;
        const d = Math.hypot(row.x - p.x, z - p.z);
        if (d > R || n[kind] >= MAX_PLANTS) continue;
        const h1 = hash2(ri, i), h2 = hash2(i, ri + 7), h3 = hash2(ri + 3, i + 11);
        const px = row.x + (h1 - 0.5) * 0.08, pz = z + (h2 - 0.5) * 0.12, base = Y + gutterY + 0.14;
        o.position.set(px, base, pz);
        o.rotation.set(0, h3 * 6.283, 0);
        o.scale.set(1, 0.94 + h1 * 0.1, 1);
        o.updateMatrix();
        refs[kind].current!.setMatrixAt(n[kind], o.matrix);
        cTmp.setHSL(0, 0, 0.82 + h2 * 0.28);
        refs[kind].current!.setColorAt(n[kind], cTmp);
        n[kind]++;
        // the twine and the stake
        if (n.thin < 3400) {
          refs.thin.current!.setMatrixAt(n.thin, bar(V(px, base + 0.05, pz), V(px + 0.03, Y + wireY, pz), 0.004));
          refs.thin.current!.setColorAt(n.thin++, twine);
          refs.thin.current!.setMatrixAt(n.thin, bar(V(row.x + 0.08, base, z + 0.04), V(px + 0.03, base - 0.02, pz + 0.05), 0.005));
          refs.thin.current!.setColorAt(n.thin++, stake);
        }
        o.rotation.set(0, 0, 0);
        o.scale.set(1, 1, 1);
        o.position.set(px + 0.03, base + 0.02, pz + 0.05);
        o.updateMatrix();
        if (n.drop < MAX_PLANTS) refs.drop.current!.setMatrixAt(n.drop++, o.matrix);
        // fruit: only close enough to see
        if (d < FRUIT_R) {
          const key = kind === "tomato" ? "truss" : "cuke";
          for (let t = 0; t < 2 && n[key] < 800; t++) {
            const a = hash2(ri + t, i * 3) * 6.283, y = base + 0.5 + t * 0.55 + hash2(i, t) * 0.25;
            o.position.set(px + Math.cos(a) * 0.14, y, pz + Math.sin(a) * 0.14);
            o.rotation.set(0, a, 0);
            o.updateMatrix();
            refs[key].current!.setMatrixAt(n[key], o.matrix);
            const ripe = hash2(ri * 3 + t, i);
            if (kind === "tomato") cTmp.set(t === 0 ? (ripe > 0.3 ? "#c8301c" : "#d9701f") : ripe > 0.5 ? "#7f9a35" : "#c9551f");
            else cTmp.set(ripe > 0.3 ? "#2d5a2a" : "#3f7334");
            refs[key].current!.setColorAt(n[key], cTmp);
            n[key]++;
          }
        }
      }
      // slabs and the gutter's hanger rods, at their own spacing
      for (let i = 0; i < rowZ.z1 - rowZ.z0; i++) {
        const z = rowZ.z0 + i + 0.5;
        if (Math.hypot(row.x - p.x, z - p.z) > R) continue;
        if (n.slab < 700) {
          o.position.set(row.x, Y + gutterY + 0.09, z);
          o.rotation.set(0, Math.PI / 2, 0);
          o.scale.set(0.96, 1, 1);
          o.updateMatrix();
          refs.slab.current!.setMatrixAt(n.slab++, o.matrix);
        }
        if (i % 2 === 0 && n.thin < 3800) {
          refs.thin.current!.setMatrixAt(n.thin, bar(V(row.x, Y + gutterY, z), V(row.x, Y + house.gutter - 0.3, z), 0.01));
          refs.thin.current!.setColorAt(n.thin++, rod);
        }
      }
    });
    for (const k of Object.keys(n) as (keyof typeof n)[]) {
      const im = refs[k].current!;
      im.count = n[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  });

  // React's instanced meshes need a colour attribute before the first frame fills them
  const seed = (m: THREE.InstancedMesh | null) => {
    if (m && !m.instanceColor) m.setColorAt(0, white);
  };
  return (
    <group>
      <instancedMesh ref={(m) => { refs.tomato.current = m; seed(m); }} args={[geos.tomato, mats.tomato, MAX_PLANTS]} />
      <instancedMesh ref={(m) => { refs.cucumber.current = m; seed(m); }} args={[geos.cucumber, mats.cucumber, MAX_PLANTS]} />
      <instancedMesh ref={(m) => { refs.truss.current = m; seed(m); }} args={[geos.truss, mats.fruit, 800]} />
      <instancedMesh ref={(m) => { refs.cuke.current = m; seed(m); }} args={[geos.cuke, mats.fruit, 800]} />
      <instancedMesh ref={refs.slab} args={[geos.slab, mats.slab, 700]} />
      <instancedMesh ref={(m) => { refs.thin.current = m; seed(m); }} args={[tubeGeo, mats.thin, 3800]} />
      <instancedMesh ref={refs.drop} args={[droplet, mats.drop, MAX_PLANTS]} />
    </group>
  );
}

/**
 * The crop from afar. Rows 1.6 m apart are under two pixels wide from the opening view, and their
 * cut-out leaves alias into moire; beyond CROP_DETAIL each compartment is one surface at canopy
 * height, its stripes in a mipmapped texture that blurs to the right colour with distance.
 */
function carpets() {
  const stripes = (leaf: string, gap: string) => {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 8;
    const g = c.getContext("2d")!;
    g.fillStyle = gap;
    g.fillRect(0, 0, 32, 8);
    g.fillStyle = leaf;
    g.fillRect(5, 0, 22, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const make = (x0: number, x1: number, leaf: string, gap: string) => {
    const w = x1 - x0, d = rowZ.z1 - rowZ.z0;
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, Y + 2.9, (rowZ.z0 + rowZ.z1) / 2);
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * w) / rowSpacing);
    return { geo, mat: new THREE.MeshStandardMaterial({ map: stripes(leaf, gap), roughness: 1 }) };
  };
  return [make(house.x0, partitionX, "#46662f", "#6c7661"), make(partitionX, house.x1, "#5a8238", "#76836a")];
}
let sharedCarpets: ReturnType<typeof carpets> | null = null;

/** Which block's patch last set the hedges' hole. */
let holeOwner: unknown = null;

let sharedHedges: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[] | null = null;

export function Crop() {
  const hedge = useMemo(
    () =>
      (sharedHedges ??= (["tomato", "cucumber"] as Kind[]).map((k) => ({
        geo: hedgeGeometry(k),
        mat: foliage(new THREE.MeshStandardMaterial({ map: hedgeTexture(k), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78 }), `hedge-${k}`, false, true),
      }))),
    [],
  );
  const far = useMemo(farMembers, []);
  const nearM = useMemo(nearMembers, []);
  const mats = useMemo(
    () => ({
      far: new THREE.MeshStandardMaterial({ metalness: 0.45, roughness: 0.45 }),
      thin: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    }),
    [],
  );
  const rect = { x0: house.x0, x1: house.x1, z0: house.z0, z1: house.z1 };
  return (
    <group name="gh-crop">
      <Far rect={house} r={CROP_DETAIL}>
        {(sharedCarpets ??= carpets()).map((c, i) => (
          <mesh key={i} geometry={c.geo} material={c.mat} />
        ))}
      </Far>
      <Near rect={house} r={CROP_DETAIL}>
        {hedge.map((h, i) => (
          <mesh key={i} geometry={h.geo} material={h.mat} castShadow />
        ))}
        <Bars list={far.list} colors={far.colors} material={mats.far} />
      </Near>
      <Near rect={rect} r={75}>
        <Bars list={nearM.list} colors={nearM.colors} material={mats.thin} />
      </Near>
      <Near rect={rect} r={42}>
        <Patch />
      </Near>
    </group>
  );
}
