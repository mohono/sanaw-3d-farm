import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { authoredBounds, distToEdge, distToLine, farmstead, inPolygon, road, roadPath, village } from "./layout";
import { patchworkFields } from "./fieldMap";
import { heightAt, riverDist } from "./terrain";
import { elevator, lake, lakeDist, railway, river, road2, turbines as windTurbines, woodland } from "./world";
import { rng } from "./Wheat";
import { light } from "./config";
import { sunDirection } from "./SkyDome";
import { bakeImpostor, texturesReady, type Impostor } from "./impostor";
import { ImpostorCards } from "./ImpostorCards";
import { refreshShadows } from "../perf";
import { avenue, estate, hq, inEstate } from "../estate/layout";

// Procedural deciduous trees (ez-tree, MIT). A few variants are generated once. The many
// distant trees (shelter belt, copse, hedgerows) are drawn as impostor cards baked from
// those variants; only the few trees close to the greenhouse keep their full mesh.

export type TreeSpot = { x: number; z: number; h: number; rot: number };

type Variant = { bark: THREE.Mesh; leaves: THREE.Mesh; height: number; update: (t: number) => void };

const cache = new Map<string, Promise<Variant>>();

function variant(preset: string, seed: number, leafCount: number, leafSize: number, tint = 0xb8c48a) {
  const key = `${preset}|${seed}|${leafCount}|${leafSize}|${tint}`;
  let v = cache.get(key);
  if (!v) {
    v = import("@dgreenheck/ez-tree").then(({ Tree }) => {
      const tree = new Tree();
      tree.loadPreset(preset);
      tree.options.seed = seed;
      tree.options.leaves.count = Math.max(4, Math.round(tree.options.leaves.count * leafCount));
      tree.options.leaves.size *= leafSize;
      // late-summer foliage, a touch darker and warmer than spring green
      tree.options.leaves.tint = tint;
      // seen from hundreds of metres: far fewer bark polygons, the leaves hide the rest
      const b = tree.options.branch as unknown as { sections: Record<number, number>; segments: Record<number, number> };
      for (const k of Object.keys(b.sections)) b.sections[+k] = Math.max(3, Math.ceil(b.sections[+k] * 0.45));
      for (const k of Object.keys(b.segments)) b.segments[+k] = Math.max(3, Math.ceil(b.segments[+k] * 0.5));
      tree.generate();
      const box = new THREE.Box3().setFromObject(tree);
      return { bark: tree.branchesMesh, leaves: tree.leavesMesh, height: box.max.y - box.min.y, update: (t: number) => tree.update(t) };
    });
    cache.set(key, v);
  }
  return v;
}

const matrixFor = (s: TreeSpot, height: number) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(s.x, heightAt(s.x, s.z) - 0.3, s.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rot),
    new THREE.Vector3().setScalar(s.h / height),
  );

type Spec = { preset: string; seed: number; leafCount: number; leafSize: number; /** leaf colour multiplier */ tint?: number };

/** Full-detail trees: instanced bark plus baked leaves (only used for the few near trees). */
function MeshTrees({ spec, spots }: { spec: Spec; spots: TreeSpot[] }) {
  const [v, setV] = useState<Variant | null>(null);
  useEffect(() => {
    let alive = true;
    variant(spec.preset, spec.seed, spec.leafCount, spec.leafSize, spec.tint).then((t) => alive && setV(t));
    return () => {
      alive = false;
    };
  }, [spec]);
  const leaves = useMemo(() => (v ? mergeGeometries(spots.map((s) => v.leaves.geometry.clone().applyMatrix4(matrixFor(s, v.height)))) : null), [v, spots]);
  const bark = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = bark.current;
    if (!v || !mesh) return;
    spots.forEach((s, i) => mesh.setMatrixAt(i, matrixFor(s, v.height)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    refreshShadows();
  }, [v, spots]);
  useFrame((s) => v?.update(s.clock.elapsedTime));
  if (!v || !leaves) return null;
  return (
    <group>
      <instancedMesh ref={bark} args={[v.bark.geometry, v.bark.material as THREE.Material, spots.length]} castShadow receiveShadow />
      <mesh geometry={leaves} material={v.leaves.material as THREE.Material} castShadow receiveShadow />
    </group>
  );
}

const impostors = new Map<string, Promise<Impostor & { treeHeight: number }>>();

/** Distant trees as cards: one baked picture per variant, one instanced quad per tree, swaying in the wind. */
function ImpostorTrees({ spec, spots }: { spec: Spec; spots: TreeSpot[] }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [imp, setImp] = useState<(Impostor & { treeHeight: number }) | null>(null);

  useEffect(() => {
    let alive = true;
    const key = JSON.stringify(spec);
    let p = impostors.get(key);
    if (!p) {
      p = variant(spec.preset, spec.seed, spec.leafCount, spec.leafSize, spec.tint).then(async (v) => {
        await texturesReady([v.bark.material as THREE.Material, v.leaves.material as THREE.Material]);
        // bake with plain matte materials: ez-tree's own leaf shader needs per-frame wind
        // uniforms, and shiny materials would bake sun highlights into the picture
        const src = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m[0] : m) as THREE.MeshStandardMaterial;
        const barkMat = new THREE.MeshStandardMaterial({ map: src(v.bark.material).map ?? null, color: "#7d7064", roughness: 1 });
        const leafSrc = src(v.leaves.material);
        const leafMat = new THREE.MeshStandardMaterial({ map: leafSrc.map ?? null, color: leafSrc.color ?? "#b8c48a", alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
        const baked = bakeImpostor(gl, [new THREE.Mesh(v.bark.geometry, barkMat), new THREE.Mesh(v.leaves.geometry, leafMat)], {
          sun: sunDirection(),
          sunColor: light.sunColor,
          sunIntensity: light.sunIntensity,
          environment: scene.environment,
        });
        return { ...baked, treeHeight: v.height };
      });
      impostors.set(key, p);
    }
    p.then((i) => alive && setImp(i));
    return () => {
      alive = false;
    };
  }, [spec, gl, scene]);

  if (!imp) return null;
  return <ImpostorCards imp={imp} objectHeight={imp.treeHeight} spots={spots} seed={spec.seed} brightness={0.78} nearRadius={24} />;
}

/** Is (x, z) free for a hedgerow or field tree (off the water, rails, roads, tracks and buildings, inside the modelled world)? */
function open(x: number, z: number) {
  const [bx0, bx1] = authoredBounds.x, [bz0, bz1] = authoredBounds.z;
  if (x > bx0 - 30 && x < bx1 + 30 && z > bz0 - 30 && z < bz1 + 30) return false;
  if (Math.hypot(x, z) > 2350 || lakeDist(x, z) < 1.5 || riverDist(x, z) < river.waterHalf + 25) return false;
  if (distToLine(x, z, railway) < 12 || distToLine(x, z, road) < 10 || distToLine(x, z, road2) < 10) return false;
  if (Math.hypot(x - farmstead.x, z - farmstead.z) < 90 || Math.hypot(x - elevator.x, z - elevator.z) < 90 || inPolygon(x, z, woodland)) return false;
  if (x > -900 && x < -400 && z > -1320 && z < -1180) return false; // the village
  return !windTurbines.some((t) => Math.hypot(x - t.x, z - t.z) < 25);
}

/**
 * The trees of the wider world, so no direction looks like another: the south-west woodland,
 * poplars along the river and around the lake, an avenue along the regional road, and across
 * the patchwork hedgerows on some field boundaries and the odd lone field tree.
 */
function worldPlantings(r: () => number, put: (x: number, z: number, h: number) => void, putIn: (k: number, x: number, z: number, h: number) => void) {
  const ASPEN = 4, PINE = 5;
  // the woodland: mostly pine, broadleaf along its edges, on a jittered grid
  const xs = woodland.map((p) => p[0]), zs = woodland.map((p) => p[1]);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 8.5)
    for (let z = Math.min(...zs); z < Math.max(...zs); z += 8.5) {
      const px = x + (r() - 0.5) * 6, pz = z + (r() - 0.5) * 6;
      if (!inPolygon(px, pz, woodland)) continue;
      const edge = distToEdge(px, pz, woodland) < 22;
      if (edge || r() < 0.25) put(px, pz, 14 + r() * 9);
      else putIn(PINE, px, pz, 18 + r() * 9);
    }
  // poplars and willows-alike along both river banks, in clumps with gaps
  const rp = roadPath(river.pts);
  for (let i = 0; i < rp.pts.length; i += 3 + Math.floor(r() * 5)) {
    const p = rp.pts[i];
    if (Math.abs(p.z) > 2400 || Math.min(distToLine(p.x, p.z, road), distToLine(p.x, p.z, road2)) < 30) continue;
    for (const side of [-1, 1]) {
      if (r() < 0.35) continue;
      const o = side * (31 + r() * 16);
      const x = p.x - p.tz * o, z = p.z + p.tx * o;
      if (r() < 0.75) putIn(ASPEN, x, z, 15 + r() * 10);
      else put(x, z, 12 + r() * 8);
    }
  }
  // trees around much of the lake's shore
  for (let a = 0; a < Math.PI * 2; a += 0.05 + r() * 0.06) {
    if (Math.sin(a * 2.3 + 1) > 0.55) continue; // an open bank or two
    const k = 1.32 + r() * 0.3, u = Math.cos(a) * lake.rx * k, v = Math.sin(a) * lake.rz * k;
    const c = Math.cos(lake.rot), sn = Math.sin(lake.rot);
    const x = lake.x + u * c + v * sn, z = lake.z - u * sn + v * c;
    if (r() < 0.5) putIn(ASPEN, x, z, 13 + r() * 9);
    else put(x, z, 11 + r() * 8);
  }
  // an avenue of trees along a stretch of the regional road, west of the farm
  for (const p of roadPath(road2).pts.filter((_, i) => i % 7 === 0)) {
    if (p.x < -900 || p.x > -160) continue;
    for (const side of [-1, 1]) put(p.x - p.tz * side * 9, p.z + p.tx * side * 9, 13 + r() * 4);
  }
  // across the patchwork: hedgerows on some field edges (each edge belongs to one field) and lone trees
  for (const f of patchworkFields()) {
    const cx = f.pts.reduce((a, p) => a + p[0], 0) / 4, cz = f.pts.reduce((a, p) => a + p[1], 0) / 4;
    for (const e of [0, 1]) {
      if (r() > 0.17) continue;
      const [ax, az] = f.pts[e], [bx, bz] = f.pts[e + 1];
      const len = Math.hypot(bx - ax, bz - az);
      // push the row out of the field, into the margin between fields
      let nx = -(bz - az) / len, nz = (bx - ax) / len;
      if (nx * ((ax + bx) / 2 - cx) + nz * ((az + bz) / 2 - cz) < 0) (nx = -nx), (nz = -nz);
      let gap = 0;
      for (let d = r() * 6; d < len; d += 6.5 + r() * 5) {
        if (gap > 0 || r() < 0.06) {
          gap = gap > 0 ? gap - 1 : 2 + Math.floor(r() * 3);
          continue;
        }
        const x = ax + ((bx - ax) * d) / len + nx * 4.5 + (r() - 0.5) * 2, z = az + ((bz - az) * d) / len + nz * 4.5 + (r() - 0.5) * 2;
        if (open(x, z)) put(x, z, 8 + r() * 7);
      }
    }
    if (r() < 0.22) {
      const [qx, qz] = f.pts[Math.floor(r() * 4)], t = 0.3 + r() * 0.4;
      const x = cx + (qx - cx) * t, z = cz + (qz - cz) * t;
      if (open(x, z)) put(x, z, 15 + r() * 7);
    }
  }
  // shade trees in the neighbour's cattle pasture in front of the estate
  for (const [x, z] of [[-196, 372], [-58, 448], [-150, 420]] as const) put(x, z, 13 + r() * 4);
}

/** Where the trees stand: a dense shelter belt behind the zones, a copse on the right, hedgerow trees on the left. */
function plantings() {
  const r = rng(77);
  // four broadleaf variants, then aspen (river and lake banks) and pine (the woodland)
  const far: TreeSpot[][] = [[], [], [], [], [], []];
  const put = (x: number, z: number, h: number) => far[Math.floor(r() * 4)].push({ x, z, h, rot: r() * Math.PI * 2 });
  const putIn = (k: number, x: number, z: number, h: number) => far[k].push({ x, z, h, rot: r() * Math.PI * 2 });

  // shelter belt: three staggered rows with an uneven front, crowns closing into one wall
  for (let x = -620; x <= 620; x += 4 + r() * 2.5) {
    const wob = Math.sin(x * 0.011) * 9 + Math.sin(x * 0.037) * 4;
    put(x, -316 + wob + (r() - 0.5) * 4, 17 + r() * 8);
    put(x + 2, -327 + wob + (r() - 0.5) * 5, 19 + r() * 8);
    if (r() < 0.6) put(x + 1, -339 + wob + (r() - 0.5) * 5, 20 + r() * 7);
    if (r() < 0.3) put(x + 1.5, -306 + wob + (r() - 0.5) * 4, 9 + r() * 5); // lower trees at the front edge
  }
  // copse to the right of the yard, between the wheat and the road
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 38;
    put(398 + Math.cos(a) * d * 1.2, -207 + Math.sin(a) * d * 0.55, 10 + r() * 9 - d * 0.08);
  }
  // shelter trees around the neighbouring farmstead and through the village gardens
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    put(farmstead.x + Math.cos(a) * (62 + r() * 18), farmstead.z + Math.sin(a) * (44 + r() * 14), 10 + r() * 8);
  }
  for (let i = 0; i < village.lane.length - 1; i++) {
    const [ax, az] = village.lane[i], [bx, bz] = village.lane[i + 1];
    for (let t = 0; t < 1; t += 0.12 + r() * 0.1) {
      const side = r() < 0.5 ? -1 : 1, off = 24 + r() * 12;
      const len = Math.hypot(bx - ax, bz - az);
      put(ax + (bx - ax) * t - ((bz - az) / len) * side * off, az + (bz - az) * t + ((bx - ax) / len) * side * off, 9 + r() * 7);
    }
  }
  // hedgerow trees along the far-left field boundary
  for (let t = 0; t <= 1; t += 0.07 + r() * 0.05) put(-472 - 88 * t + (r() - 0.5) * 4, -178 + 300 * t, 9 + r() * 7);
  worldPlantings(r, put, putIn);
  // none inside the estate (it plants its own), nor on the neighbour's ploughed field east of it
  // (filtered after every random draw, so nothing else moves)
  const onFarm = (s: TreeSpot) => inEstate(s.x, s.z, 6) || (s.x > estate.x1 && s.x < 740 && s.z > -180 && s.z < estate.z1 + 12);
  for (const list of far) list.splice(0, list.length, ...list.filter((s) => !onFarm(s)));
  // the estate's own planting, on a random stream of its own so nothing else moves: the avenue up
  // the main road, and shade trees in the owner's garden
  const re = rng(131);
  for (const z of avenue.z) far[1].push({ x: avenue.x + (re() - 0.5) * 0.8, z: z + (re() - 0.5) * 1.2, h: 12 + re() * 2, rot: re() * Math.PI * 2 });
  const G = hq.garden;
  for (const [x, z] of [[G.x0 + 6, G.z0 + 6], [G.x0 + 5, G.z0 + 30], [G.x1 - 7, G.z0 + 7], [G.x1 - 6, G.z0 + 32], [G.x1 - 18, G.z1 - 6], [G.x1 - 34, G.z1 - 7], [G.x0 + 30, G.z0 + 5]] as const)
    far[re() < 0.5 ? 2 : 3].push({ x, z, h: 6.5 + re() * 2.5, rot: re() * Math.PI * 2 });
  // shade trees around the greenhouse service house and behind the glass house (full detail)
  const near: TreeSpot[] = [
    { x: 80, z: -58, h: 12, rot: 0.4 },
    { x: -70, z: -178, h: 14, rot: 2.1 },
    { x: 74, z: -180, h: 13, rot: 4.0 },
  ];
  return { far, near };
}

const specs: Spec[] = [
  { preset: "Oak Large", seed: 11, leafCount: 0.4, leafSize: 2.6 },
  { preset: "Ash Large", seed: 23, leafCount: 0.45, leafSize: 2.4 },
  { preset: "Oak Medium", seed: 37, leafCount: 0.5, leafSize: 2.4 },
  { preset: "Ash Medium", seed: 51, leafCount: 0.45, leafSize: 2.4 },
  // the aspen preset is in autumn colour; a green tint brings it back to late summer
  { preset: "Aspen Large", seed: 61, leafCount: 0.5, leafSize: 2.2, tint: 0x6f9a52 },
  { preset: "Pine Large", seed: 73, leafCount: 0.7, leafSize: 1.5 },
];

export function Trees() {
  const { far, near } = useMemo(plantings, []);
  return (
    <group>
      {specs.map((spec, i) => (
        <ImpostorTrees key={spec.preset} spec={spec} spots={far[i]} />
      ))}
      <MeshTrees spec={specs[2]} spots={near} />
    </group>
  );
}
