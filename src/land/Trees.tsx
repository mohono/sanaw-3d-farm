import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { heightAt } from "./terrain";
import { rng } from "./Wheat";
import { light } from "./config";
import { sunDirection } from "./SkyDome";
import { bakeImpostor, texturesReady, type Impostor } from "./impostor";
import { ImpostorCards } from "./ImpostorCards";
import { refreshShadows } from "../perf";

// Procedural deciduous trees (ez-tree, MIT). A few variants are generated once. The many
// distant trees (shelter belt, copse, hedgerows) are drawn as impostor cards baked from
// those variants; only the few trees close to the greenhouse keep their full mesh.

export type TreeSpot = { x: number; z: number; h: number; rot: number };

type Variant = { bark: THREE.Mesh; leaves: THREE.Mesh; height: number; update: (t: number) => void };

const cache = new Map<string, Promise<Variant>>();

function variant(preset: string, seed: number, leafCount: number, leafSize: number) {
  const key = `${preset}|${seed}|${leafCount}|${leafSize}`;
  let v = cache.get(key);
  if (!v) {
    v = import("@dgreenheck/ez-tree").then(({ Tree }) => {
      const tree = new Tree();
      tree.loadPreset(preset);
      tree.options.seed = seed;
      tree.options.leaves.count = Math.max(4, Math.round(tree.options.leaves.count * leafCount));
      tree.options.leaves.size *= leafSize;
      // late-summer foliage, a touch darker and warmer than spring green
      tree.options.leaves.tint = 0xb8c48a;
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

type Spec = { preset: string; seed: number; leafCount: number; leafSize: number };

/** Full-detail trees: instanced bark plus baked leaves (only used for the few near trees). */
function MeshTrees({ spec, spots }: { spec: Spec; spots: TreeSpot[] }) {
  const [v, setV] = useState<Variant | null>(null);
  useEffect(() => {
    let alive = true;
    variant(spec.preset, spec.seed, spec.leafCount, spec.leafSize).then((t) => alive && setV(t));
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
      p = variant(spec.preset, spec.seed, spec.leafCount, spec.leafSize).then(async (v) => {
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

/** Where the trees stand: a dense shelter belt behind the zones, a copse on the right, hedgerow trees on the left. */
function plantings() {
  const r = rng(77);
  const far: TreeSpot[][] = [[], [], [], []];
  const put = (x: number, z: number, h: number) => far[Math.floor(r() * far.length)].push({ x, z, h, rot: r() * Math.PI * 2 });

  // shelter belt: three staggered rows with an uneven front, crowns closing into one wall
  for (let x = -620; x <= 620; x += 4 + r() * 2.5) {
    const wob = Math.sin(x * 0.011) * 9 + Math.sin(x * 0.037) * 4;
    put(x, -316 + wob + (r() - 0.5) * 4, 17 + r() * 8);
    put(x + 2, -327 + wob + (r() - 0.5) * 5, 19 + r() * 8);
    if (r() < 0.6) put(x + 1, -339 + wob + (r() - 0.5) * 5, 20 + r() * 7);
    if (r() < 0.3) put(x + 1.5, -306 + wob + (r() - 0.5) * 4, 9 + r() * 5); // lower trees at the front edge
  }
  // copse to the right of the yard
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 38;
    put(372 + Math.cos(a) * d * 1.3, -238 + Math.sin(a) * d * 0.8, 10 + r() * 9 - d * 0.08);
  }
  // hedgerow trees along the far-left field boundary
  for (let t = 0; t <= 1; t += 0.07 + r() * 0.05) put(-472 - 88 * t + (r() - 0.5) * 4, -178 + 300 * t, 9 + r() * 7);
  // shade trees around the greenhouse service house and behind the glass house (full detail)
  const near: TreeSpot[] = [
    { x: 54, z: -58, h: 12, rot: 0.4 },
    { x: -40, z: -186, h: 14, rot: 2.1 },
    { x: 50, z: -188, h: 13, rot: 4.0 },
  ];
  return { far, near };
}

const specs: Spec[] = [
  { preset: "Oak Large", seed: 11, leafCount: 0.4, leafSize: 2.6 },
  { preset: "Ash Large", seed: 23, leafCount: 0.45, leafSize: 2.4 },
  { preset: "Oak Medium", seed: 37, leafCount: 0.5, leafSize: 2.4 },
  { preset: "Ash Medium", seed: 51, leafCount: 0.45, leafSize: 2.4 },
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
