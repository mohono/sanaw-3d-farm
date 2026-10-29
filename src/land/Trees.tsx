import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { heightAt } from "./terrain";
import { rng } from "./Wheat";

// Procedural deciduous trees (ez-tree, MIT): a few variants generated once, then placed
// many times. Bark is instanced; leaves are baked into one mesh per variant because the
// ez-tree leaf shader sways leaves in the vertex stage and ignores instance matrices.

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

function TreeGroup({ preset, seed, spots, leafCount = 0.5, leafSize = 1.6 }: { preset: string; seed: number; spots: TreeSpot[]; leafCount?: number; leafSize?: number }) {
  const [v, setV] = useState<Variant | null>(null);
  useEffect(() => {
    let alive = true;
    variant(preset, seed, leafCount, leafSize).then((t) => alive && setV(t));
    return () => {
      alive = false;
    };
  }, [preset, seed, leafCount, leafSize]);

  const leaves = useMemo(() => (v ? mergeGeometries(spots.map((s) => v.leaves.geometry.clone().applyMatrix4(matrixFor(s, v.height)))) : null), [v, spots]);
  const bark = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = bark.current;
    if (!v || !mesh) return;
    spots.forEach((s, i) => mesh.setMatrixAt(i, matrixFor(s, v.height)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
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

/** Where the trees stand: a dense shelter belt behind the zones, a copse on the right, hedgerow trees on the left. */
function plantings() {
  const r = rng(77);
  const groups: TreeSpot[][] = [[], [], [], []];
  const put = (x: number, z: number, h: number) => groups[Math.floor(r() * groups.length)].push({ x, z, h, rot: r() * Math.PI * 2 });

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
  // shade trees around the greenhouse service house and behind the glass house
  put(54, -58, 12);
  put(-40, -186, 14);
  put(50, -188, 13);
  return groups;
}

export function Trees() {
  const groups = useMemo(plantings, []);
  return (
    <group>
      <TreeGroup preset="Oak Large" seed={11} spots={groups[0]} leafCount={0.4} leafSize={2.6} />
      <TreeGroup preset="Ash Large" seed={23} spots={groups[1]} leafCount={0.45} leafSize={2.4} />
      <TreeGroup preset="Oak Medium" seed={37} spots={groups[2]} leafCount={0.5} leafSize={2.4} />
      <TreeGroup preset="Aspen Large" seed={51} spots={groups[3]} leafCount={0.45} leafSize={2.3} />
    </group>
  );
}
