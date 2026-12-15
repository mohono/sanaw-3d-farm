import { REAL } from "../real/flag";
import { getPack } from "../real/realize";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bar, plain, tint, tube, V } from "../kit/geo";
import { Near, hash2, tubeGeo } from "../kit/scene";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { rng } from "../land/Wheat";
import { wind, windGLSL } from "../land/wind";
import { joinZ, IN_ROW, lot, PICKED_TO, runs, TREE_H } from "./layout";
import { hedgeHole, KAOLIN, KAOLIN_GLSL } from "./Rows";

// The trees themselves, close up: only those within R of the camera, in a patch rebuilt as it
// moves, while the far hedges cut a hole for them. Each is a tall spindle on M9: a whitewashed
// trunk with the graft's swelling just above the soil, a single central leader tied to its conduit
// stake and the wires, short weak side branches, leaf sprays along them, and this July's fruit.

const R = 24, FRUIT_R = 13;
const MAX_TREES = 560, MAX_FRUIT = 1100, MAX_THIN = 1300;

/** A spray of apple leaves on a transparent card. */
function leafTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(13);
  for (let i = 0; i < 120; i++) {
    const x = S * (0.1 + r() * 0.8), y = S * (0.1 + r() * 0.8), a = r() * Math.PI * 2;
    if (Math.hypot(x / S - 0.5, y / S - 0.5) > 0.44) continue;
    const len = 30 + r() * 20, w = len * 0.38, l = 0.55 + r() * 0.5;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const grd = g.createLinearGradient(0, -w, 0, w);
    grd.addColorStop(0, `rgb(${Math.round(78 * l)},${Math.round(112 * l)},${Math.round(50 * l)})`);
    grd.addColorStop(1, `rgb(${Math.round(44 * l)},${Math.round(76 * l)},${Math.round(32 * l)})`);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.3, -w, len * 0.85, -w * 0.6, len, 0);
    g.bezierCurveTo(len * 0.85, w * 0.6, len * 0.3, w, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(${Math.round(160 * l)},${Math.round(180 * l)},${Math.round(120 * l)},0.5)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(len * 0.9, 0);
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const crown = (h: number) => {
  const k = THREE.MathUtils.clamp((h - 0.5) / (TREE_H - 0.5), 0, 1);
  return 0.66 * (1 - 0.42 * k) * Math.sqrt(Math.max(0, 1 - Math.pow(k, 5)));
};

function branches() {
  const r = rng(201);
  const out: { a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  for (let i = 0; i < 22; i++) {
    const y = 0.62 + (i / 22) * (TREE_H - 0.8), az = i * 2.4 + r() * 0.5, len = crown(y) * (0.8 + r() * 0.3);
    out.push({ a: V(0, y, 0), b: V(Math.cos(az) * len, y + len * (0.1 + r() * 0.35), Math.sin(az) * len) });
  }
  return out;
}

function woodGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  // trunk, whitewashed to the first branches against sunscald; the graft union's swelling; then the leader
  parts.push(tint(tube(V(0, 0, 0), V(0.01, 0.16, 0), 0.05, 7, 0.05), "#5c4a38"));
  parts.push(tint(new THREE.SphereGeometry(0.066, 7, 5).scale(1, 0.8, 1).translate(0.01, 0.2, 0), "#6b5945"));
  parts.push(tint(tube(V(0.01, 0.24, 0), V(0.015, 0.62, 0.005), 0.046, 7, 0.04), "#c9c5b6"));
  parts.push(tint(tube(V(0.015, 0.62, 0.005), V(0.02, TREE_H - 0.06, 0), 0.036, 6, 0.008), "#54493b"));
  for (const b of branches()) parts.push(tint(tube(b.a, b.b, 0.013, 4, 0.004), "#5a4e40"));
  return mergeGeometries(parts);
}

function leafGeometry() {
  const r = rng(29);
  const parts: THREE.BufferGeometry[] = [];
  const card = (p: THREE.Vector3, size: number) => {
    const q = new THREE.PlaneGeometry(size, size);
    q.rotateX(r() * Math.PI);
    q.rotateY(r() * Math.PI * 2);
    q.translate(p.x, p.y, p.z);
    const g = plain(q), nor = g.getAttribute("normal"), v = new THREE.Vector3();
    // mostly upward normals: the canopy reads as one soft mass, not as cards each catching the low sun
    for (let k = 0; k < nor.count; k++) {
      v.set(nor.getX(k) * 0.15, nor.getY(k) * 0.15 + 1, nor.getZ(k) * 0.15).normalize();
      nor.setXYZ(k, v.x, v.y, v.z);
    }
    parts.push(g);
  };
  for (const b of branches()) {
    card(b.a.clone().lerp(b.b, 0.5), 0.56 + r() * 0.18);
    card(b.b, 0.5 + r() * 0.16);
  }
  // round the leader, up to its tip
  for (let y = 0.8; y < TREE_H; y += 0.2) card(V((r() - 0.5) * 0.22, y, (r() - 0.5) * 0.22), 0.5 + r() * 0.12);
  return mergeGeometries(parts);
}

function leafMaterial(dusted: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uOrSun = { value: sunDirection() };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nvarying float vOrH;\n${windGLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec3 w = (instanceMatrix * vec4(position, 1.0)).xyz;
          vOrH = position.y / ${TREE_H.toFixed(1)};
          float g = gustAt(w.xz, uTime);
          transformed.x += (g * 0.05 + sin(uTime * 2.3 + w.z * 3.1 + w.y * 2.0) * 0.012) * vOrH * vOrH;
          transformed.z += sin(uTime * 1.7 + w.x * 2.7 + w.y * 1.4) * 0.012 * vOrH;
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uOrSun;\nvarying float vOrH;\n${KAOLIN_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb = orKaolin(diffuseColor.rgb, ${dusted ? "1.0" : "0.0"});`)
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;"))
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0);\nmaterial.specularColorBlended = vec3(0.0);\nmaterial.specularF90 = 0.0;")
      .replace(
        "#include <opaque_fragment>",
        `{
          float orBack = pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uOrSun, 0.0)).xyz)), 0.0), 3.0);
          outgoingLight += diffuseColor.rgb * vec3(0.9, 0.78, 0.26) * orBack * (0.2 + 0.85 * smoothstep(0.5, 0.97, vOrH));
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `orchard-leaf-${dusted}`;
  return m;
}

const white = new THREE.Color("#ffffff");
const cTmp = new THREE.Color();
const stake = new THREE.Color("#8f9598"), tie = new THREE.Color("#2b2d2e"), pipe = new THREE.Color("#141516");

function Patch() {
  const camera = useThree((s) => s.camera);
  const geos = useMemo(() => ({ wood: woodGeometry(), leaf: leafGeometry(), fruit: (REAL && getPack("apple")?.get("self")) || new THREE.IcosahedronGeometry(1, 1) }), []);
  const mats = useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
      plain: leafMaterial(false),
      dusted: leafMaterial(true),
      fruit: new THREE.MeshStandardMaterial({ roughness: 0.42 }),
      thin: new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2 }),
    }),
    [],
  );
  const refs = {
    wood: useRef<THREE.InstancedMesh>(null),
    plain: useRef<THREE.InstancedMesh>(null),
    dusted: useRef<THREE.InstancedMesh>(null),
    fruit: useRef<THREE.InstancedMesh>(null),
    thin: useRef<THREE.InstancedMesh>(null),
  };
  const last = useRef(new THREE.Vector2(1e9, 1e9));
  const o = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    for (const r of Object.values(refs)) if (r.current) r.current.count = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const p = camera.position;
    const inside = p.y < 16 && p.x > lot.x0 - R && p.x < lot.x1 + R && p.z > lot.z0 - R && p.z < lot.z1 + R;
    hedgeHole.value.set(p.x, p.z, inside ? R - 0.6 : 0);
    if (!inside) {
      for (const r of Object.values(refs)) if (r.current) r.current.count = 0;
      last.current.set(1e9, 1e9);
      return;
    }
    // (an empty patch always refills: nothing has been drawn yet, however little the camera moved)
    if (refs.wood.current?.count && last.current.distanceTo(new THREE.Vector2(p.x, p.z)) < 2.5) return;
    last.current.set(p.x, p.z);
    const n = { wood: 0, plain: 0, dusted: 0, fruit: 0, thin: 0 };
    for (const run of runs) {
      if (Math.abs(run.x - p.x) > R) continue;
      const steps = Math.floor((run.z1 - run.z0) / IN_ROW) - (run.z1 === joinZ ? 1 : 0);
      const golab = run.block === "golab", picked = golab && run.k <= PICKED_TO;
      const leaf = KAOLIN[run.block] ? "dusted" : "plain";
      for (let i = 0; i <= steps; i++) {
        const z = run.z0 + i * IN_ROW;
        const d = Math.hypot(run.x - p.x, z - p.z);
        if (d > R || n.wood >= MAX_TREES) continue;
        const h1 = hash2(run.k, i), h2 = hash2(i, run.k + 7), h3 = hash2(run.k + 3, i + 11);
        const px = run.x + (h1 - 0.5) * 0.06, pz = z + (h2 - 0.5) * 0.1, g = groundAt(px, pz) - 0.02;
        const sc = 0.9 + h3 * 0.18;
        o.position.set(px, g, pz);
        o.rotation.set(0, h3 * 6.283, 0);
        o.scale.set(0.92 + h1 * 0.16, sc, 0.92 + h2 * 0.16);
        o.updateMatrix();
        refs.wood.current!.setMatrixAt(n.wood, o.matrix);
        refs[leaf].current!.setMatrixAt(n[leaf], o.matrix);
        cTmp.setRGB(1.12 + h2 * 0.26, 1.2 + h1 * 0.2, 1.05 + h3 * 0.2);
        refs[leaf].current!.setColorAt(n[leaf], cTmp);
        n[leaf]++;
        n.wood++;
        // the conduit stake and two ties
        if (n.thin < MAX_THIN - 3) {
          refs.thin.current!.setMatrixAt(n.thin, bar(V(px + 0.07, g - 0.1, pz), V(px + 0.07, g + TREE_H * sc - 0.15, pz), 0.016));
          refs.thin.current!.setColorAt(n.thin++, stake);
          for (const y of [1.1, 2.0]) {
            refs.thin.current!.setMatrixAt(n.thin, bar(V(px, g + y, pz), V(px + 0.08, g + y, pz), 0.02));
            refs.thin.current!.setColorAt(n.thin++, tie);
          }
        }
        // this July's fruit: green and sizing on the main crop, a first blush on the reds, yellow and ready on the Golab rows
        if (d < FRUIT_R && !picked) {
          const count = golab ? 7 : 5;
          for (let t = 0; t < count && n.fruit < MAX_FRUIT; t++) {
            const a = hash2(run.k + t, i * 3) * 6.283, y = 0.75 + hash2(i, t + 2) * 1.75, rad = crown(y) * (0.55 + hash2(t, i) * 0.5);
            const size = golab ? 0.036 + h1 * 0.006 : 0.03 + h2 * 0.006;
            o.position.set(px + Math.cos(a) * rad, g + y * sc, pz + Math.sin(a) * rad);
            o.rotation.set(0, 0, 0);
            o.scale.setScalar(size);
            o.updateMatrix();
            refs.fruit.current!.setMatrixAt(n.fruit, o.matrix);
            const redRow = ((run.k % 4) + 4) % 4 < 2;
            const v = hash2(t + 9, i + run.k);
            if (golab) cTmp.setRGB(0.62 + v * 0.14, 0.5 + v * 0.1, 0.1 + v * 0.05);
            else if (redRow) cTmp.setRGB(0.46 + v * 0.34, 0.52 - v * 0.2, 0.17);
            else cTmp.setRGB(0.5 + v * 0.1, 0.62 + v * 0.08, 0.2);
            refs.fruit.current!.setColorAt(n.fruit++, cTmp);
          }
        }
      }
    }
    for (const k of Object.keys(n) as (keyof typeof n)[]) {
      const im = refs[k].current!;
      im.count = n[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  });

  const seed = (m: THREE.InstancedMesh | null) => {
    if (m && !m.instanceColor) m.setColorAt(0, white);
  };
  return (
    <group>
      <instancedMesh ref={refs.wood} args={[geos.wood, mats.wood, MAX_TREES]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={(m) => { refs.plain.current = m; seed(m); }} args={[geos.leaf, mats.plain, MAX_TREES]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={(m) => { refs.dusted.current = m; seed(m); }} args={[geos.leaf, mats.dusted, MAX_TREES]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={(m) => { refs.fruit.current = m; seed(m); }} args={[geos.fruit, mats.fruit, MAX_FRUIT]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={(m) => { refs.thin.current = m; seed(m); }} args={[tubeGeo, mats.thin, MAX_THIN]} frustumCulled={false} />
      <DripLines pipe={pipe} />
    </group>
  );
}

/** The drip line along each row near the camera: a black lateral clipped to the lowest wire's height. */
function DripLines({ pipe: color }: { pipe: THREE.Color }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), [color]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    runs.forEach((run, i) => m.setMatrixAt(i, bar(V(run.x + 0.04, groundAt(run.x, run.z0) + 0.42, run.z0), V(run.x + 0.04, groundAt(run.x, run.z1) + 0.42, run.z1), 0.018)));
    m.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[tubeGeo, mat, runs.length]} frustumCulled={false} />;
}

export function Trees() {
  return (
    <Near rect={lot} r={52}>
      <Patch />
    </Near>
  );
}
