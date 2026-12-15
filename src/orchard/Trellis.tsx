import { useMemo } from "react";
import * as THREE from "three";
import { bar, V } from "../kit/geo";
import { Bars, Near } from "../kit/scene";
import { groundAt } from "../land/terrain";
import { frontAlley, joinZ, lot, runs, TREE_H } from "./layout";

// The trellis an M9 tree leans on for life, its roots being too weak to hold it up. A line post every
// 6.25 m, standing a little above the canopy; at each end of a run a stouter end post raked back
// against the wires, with its anchor stay in the ground; four high-tensile wires along the row.
// The wires and stays only draw close up, where they are more than a fraction of a pixel.

// A change of variety in the middle of a row needs no end posts or anchors.
const trellises = runs.filter((r) => r.z0 !== joinZ).map((r) => r.z1 === joinZ ? { ...r, z1: frontAlley.z0 } : r);
const POST_EVERY = 6.25;
const POST_H = TREE_H + 0.55;
const WIRES = [0.75, 1.45, 2.15, 2.9];

const concrete = new THREE.Color("#a9a69c"), steel = new THREE.Color("#c6cacb");

function farPosts() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  for (const run of trellises) {
    const n = Math.round((run.z1 - run.z0) / POST_EVERY);
    for (let i = 0; i <= n; i++) {
      const z = run.z0 + ((run.z1 - run.z0) * i) / n, g = groundAt(run.x, z);
      const end = i === 0 || i === n;
      const rake = i === 0 ? -0.35 : i === n ? 0.35 : 0;
      list.push(bar(V(run.x, g - 0.1, z), V(run.x, g + POST_H + (end ? 0.05 : 0), z + rake), end ? 0.13 : 0.085));
      colors.push(concrete);
    }
  }
  return { list, colors };
}

function nearLines() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  for (const run of trellises) {
    const ga = groundAt(run.x, run.z0), gb = groundAt(run.x, run.z1);
    for (const h of WIRES) {
      list.push(bar(V(run.x, ga + h, run.z0 - 0.15), V(run.x, gb + h, run.z1 + 0.15), 0.006));
      colors.push(steel);
    }
    // the anchor stays, out past the row's ends
    for (const [z, s, g] of [[run.z0, -1, ga], [run.z1, 1, gb]] as const) {
      list.push(bar(V(run.x, g + POST_H - 0.25, z + s * 0.3), V(run.x, g, z + s * 1.7), 0.012));
      colors.push(steel);
      list.push(bar(V(run.x, g - 0.05, z + s * 1.7), V(run.x, g + 0.16, z + s * 1.7), 0.05));
      colors.push(steel);
    }
  }
  return { list, colors };
}

export function Trellis() {
  const far = useMemo(farPosts, []);
  const near = useMemo(nearLines, []);
  const postMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.85 }), []);
  const wireMat = useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.45 }), []);
  return (
    <group name="or-trellis">
      <Bars list={far.list} colors={far.colors} material={postMat} receiveShadow />
      <Near rect={lot} r={70}>
        <Bars list={near.list} colors={near.colors} material={wireMat} />
      </Near>
    </group>
  );
}
